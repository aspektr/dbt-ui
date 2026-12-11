import type postgres from "postgres";
import type { Account } from "@/lib/auth/session";
import { ensureDatabase, sql } from "@/lib/db";
import { isLocalAdmin } from "@/lib/auth/local-admin";
import { assignments } from "./object-access";
import type { ReviewRole } from "./editor-types";

export type Review = {
  id: string; name: string; status: string | null; status_id: string | null; status_entered_at: string | null; version: number;
  category: "raw_status" | "status" | null; roles: ReviewRole[];
};

function reviewObjects(user: Account) {
  const email = user.verifiedEmail?.trim().toLowerCase() || null;
  return sql`FROM catalog_objects o
    LEFT JOIN dictionary_values status ON status.id = o.status_id
    ${assignments}
    CROSS JOIN LATERAL (SELECT array_remove(ARRAY[
      CASE WHEN 'owner' = ANY(status.review_roles) AND lower(trim(owner.email)) = ${email} THEN 'owner' END,
      CASE WHEN 'steward' = ANY(status.review_roles) AND lower(trim(steward.email)) = ${email} THEN 'steward' END
    ], NULL) AS roles) matches
    WHERE o.deleted_at IS NULL AND status.is_final IS NOT TRUE
      AND (${isLocalAdmin(user)} OR cardinality(matches.roles) > 0)`;
}

const fields = sql`o.id, o.name, o.version, o.status_id, to_char(o.status_entered_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS status_entered_at,
  status.label AS status, status.category, matches.roles`;

export async function reviewList(user: Account) {
  await ensureDatabase();
  return sql<Review[]>`SELECT ${fields} ${reviewObjects(user)} ORDER BY o.name, o.id`;
}

export async function reviewCount(user: Account) {
  await ensureDatabase();
  const [row] = await sql`SELECT count(*)::int AS count ${reviewObjects(user)}`;
  return Number(row.count);
}

export async function findReview(id: string, user: Account) {
  await ensureDatabase();
  const [row] = await sql<Review[]>`SELECT ${fields} ${reviewObjects(user)} AND o.id = ${id}`;
  return row;
}

export class ReviewError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

// Caller holds the object row lock before checking its current assignment and version.
export async function checkReview(tx: postgres.TransactionSql, id: string, user: Account, version: number) {
  const [review] = await tx<Review[]>`SELECT ${fields} ${reviewObjects(user)} AND o.id = ${id}`;
  if (!review) throw new ReviewError(403, "Объект больше не находится у вас на ревью");
  if (review.version !== version) throw new ReviewError(409, "Объект изменился. Откройте его заново.");
  return review;
}

export async function changeReviewStatus(id: string, user: Account, version: number, statusId: string) {
  await ensureDatabase();
  await sql.begin(async tx => {
    await tx`SELECT id FROM catalog_objects WHERE id = ${id} FOR UPDATE`;
    const review = await checkReview(tx, id, user, version);
    const [status] = await tx`SELECT id FROM dictionary_values WHERE id = ${statusId}
      AND category = ${review.category} AND is_active FOR SHARE`;
    if (!status || statusId === review.status_id) throw new ReviewError(400, "Выберите другой активный статус");
    const { issuer, subject, name } = user;
    await tx`UPDATE catalog_objects SET status_id = ${statusId}, version = version + 1,
      updated_at = now(), updated_by = ${tx.json({ issuer, subject, name })} WHERE id = ${id}`;
    await tx`INSERT INTO audit_log (entity_type, entity_id, action, payload)
      VALUES ('catalog_object', ${id}, 'update', ${tx.json({ status_id: statusId, previous_status_id: review.status_id })})`;
  });
}
