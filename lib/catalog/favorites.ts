import type { Account } from "@/lib/auth/session";
import { ensureDatabase, sql } from "@/lib/db";
import type { Review } from "./reviews";

export type Favorite = Pick<Review, "id" | "name" | "status" | "status_id" | "category" | "status_entered_at">;

export async function favoriteList(user: Account) {
  await ensureDatabase();
  return sql<Favorite[]>`SELECT o.id, o.name, o.status_id, s.category, s.label AS status,
    to_char(o.status_entered_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS status_entered_at
    FROM object_favorites f JOIN catalog_objects o ON o.id = f.object_id
    LEFT JOIN dictionary_values s ON s.id = o.status_id
    WHERE f.issuer = ${user.issuer} AND f.subject = ${user.subject} AND o.deleted_at IS NULL
    ORDER BY o.name, o.id`;
}

export async function setFavorite(user: Account, id: string, saved: boolean) {
  await ensureDatabase();
  if (!saved) {
    await sql`DELETE FROM object_favorites WHERE issuer = ${user.issuer} AND subject = ${user.subject} AND object_id = ${id}`;
    return true;
  }
  return sql.begin(async tx => {
    const [object] = await tx`SELECT id FROM catalog_objects WHERE id = ${id} AND deleted_at IS NULL FOR SHARE`;
    if (!object) return false;
    await tx`INSERT INTO object_favorites VALUES (${user.issuer}, ${user.subject}, ${id}) ON CONFLICT DO NOTHING`;
    return true;
  });
}
