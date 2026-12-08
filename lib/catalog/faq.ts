import { randomUUID } from "node:crypto";
import type { Account } from "@/lib/auth/session";
import { ensureDatabase, sql } from "@/lib/db";
import type { FaqThread, ObjectFaq, ProfileQuestion } from "./faq-types";

export class FaqError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

// Use the same effective owner as the catalog card, including inherited system owners.
const assignments = sql`
  LEFT JOIN dictionary_values source ON source.id = o.source_system_id
  LEFT JOIN dictionary_values owner ON owner.id = CASE WHEN o.source_system_id IS NULL
    THEN o.owner_id ELSE source.owner_id END AND owner.category = 'owner'
  LEFT JOIN dictionary_values steward ON steward.id = o.steward_id AND steward.category = 'steward'`;

function responsible(user: Account | null) {
  return sql`COALESCE(lower(${user?.verifiedEmail || null}::text)
    IN (lower(trim(owner.email)), lower(trim(steward.email))), false)`;
}

export async function readFaq(objectId: string, user: Account | null): Promise<ObjectFaq> {
  await ensureDatabase();
  return sql.begin("isolation level repeatable read read only", async tx => {
    const [object] = await tx`SELECT ${responsible(user)} AS allowed FROM catalog_objects o
      ${assignments} WHERE o.id = ${objectId} AND o.deleted_at IS NULL`;
    if (!object) throw new FaqError(404, "Объект не найден");
    const threads = await tx<FaqThread[]>`SELECT t.id, title, question, t.author_name, answered,
      COALESCE(author_issuer = ${user?.issuer ?? null} AND author_subject = ${user?.subject ?? null}, false) AS mine,
      COALESCE((SELECT json_agg(json_build_object('id', m.id::text, 'kind', kind, 'author_name', m.author_name,
        'body', body) ORDER BY m.id) FROM faq_messages m WHERE thread_id = t.id), '[]') AS messages
      FROM faq_threads t WHERE object_id = ${objectId} ORDER BY created_at DESC, t.id`;
    return { canModerate: Boolean(object.allowed), threads: [...threads] };
  });
}

export type FaqAction = "create" | "answer" | "clarification" | "rename" | "delete";

function field(value: unknown, label: string, limit: number) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > limit) {
    throw new FaqError(400, `Поле «${label}» должно содержать от 1 до ${limit} символов`);
  }
  return value.trim();
}

export async function changeFaq(objectId: string, threadId: string | undefined, user: Account,
  action: FaqAction, input: Record<string, unknown>) {
  await ensureDatabase();
  return sql.begin(async tx => {
    const [object] = await tx`SELECT ${responsible(user)} AS allowed FROM catalog_objects o
      ${assignments} WHERE o.id = ${objectId} AND o.deleted_at IS NULL FOR SHARE OF o`;
    if (!object) throw new FaqError(404, "Объект не найден");
    if (action === "create") {
      const id = randomUUID();
      await tx`INSERT INTO faq_threads (id, object_id, title, question, author_issuer, author_subject, author_name)
        VALUES (${id}, ${objectId}, ${field(input.title, "Тема", 200)}, ${field(input.body, "Вопрос", 10000)},
          ${user.issuer}, ${user.subject}, ${user.name})`;
      return { id };
    }
    const [thread] = await tx`SELECT author_issuer, author_subject FROM faq_threads
      WHERE id = ${threadId!} AND object_id = ${objectId} FOR UPDATE`;
    if (!thread) throw new FaqError(404, "Тема не найдена");
    const mine = thread.author_issuer === user.issuer && thread.author_subject === user.subject;
    if (!(action === "clarification" ? mine : object.allowed)) throw new FaqError(403, "Доступ запрещён");
    if (action === "delete") {
      await tx`DELETE FROM faq_threads WHERE id = ${threadId!}`;
    } else if (action === "rename") {
      await tx`UPDATE faq_threads SET title = ${field(input.title, "Тема", 200)} WHERE id = ${threadId!}`;
    } else {
      await tx`INSERT INTO faq_messages (thread_id, kind, author_name, body)
        VALUES (${threadId!}, ${action}, ${user.name}, ${field(input.body, "Сообщение", 10000)})`;
      await tx`UPDATE faq_threads SET answered = ${action === "answer"} WHERE id = ${threadId!}`;
    }
    return { id: threadId! };
  });
}

export async function profileFaq(user: Account) {
  await ensureDatabase();
  const questions = await sql<(ProfileQuestion & { mine: boolean; pending: boolean })[]>`
    SELECT t.id, title, answered, object_id, o.name AS object_name,
      author_issuer = ${user.issuer} AND author_subject = ${user.subject} AS mine,
      NOT answered AND ${responsible(user)} AS pending
    FROM faq_threads t JOIN catalog_objects o ON o.id = t.object_id ${assignments}
    WHERE o.deleted_at IS NULL AND ((author_issuer = ${user.issuer} AND author_subject = ${user.subject})
      OR (NOT answered AND ${responsible(user)})) ORDER BY o.name, object_id, t.created_at DESC`;
  return { mine: questions.filter(t => t.mine), pending: questions.filter(t => t.pending) };
}

export async function pendingCount(user: Account) {
  if (!user.verifiedEmail) return 0;
  await ensureDatabase();
  const [row] = await sql`SELECT count(*)::int AS n FROM faq_threads t
    JOIN catalog_objects o ON o.id = t.object_id ${assignments}
    WHERE o.deleted_at IS NULL AND NOT t.answered AND ${responsible(user)}`;
  return Number(row.n);
}
