import type { Account } from "@/lib/auth/session";
import { sql } from "@/lib/db";

// Use the same effective owner as the catalog card, including inherited system owners.
export const assignments = sql`
  LEFT JOIN dictionary_values source ON source.id = o.source_system_id
  LEFT JOIN dictionary_values owner ON owner.id = CASE WHEN o.source_system_id IS NULL
    THEN o.owner_id ELSE source.owner_id END AND owner.category = 'owner'
  LEFT JOIN dictionary_values steward ON steward.id = o.steward_id AND steward.category = 'steward'`;

export function responsible(user: Account | null) {
  return sql`COALESCE(lower(${user?.verifiedEmail || null}::text)
    IN (lower(trim(owner.email)), lower(trim(steward.email))), false)`;
}

export function canManageObjectContent(user: Account | null) {
  const admin = user?.issuer === "local" && user.subject === "admin";
  return sql`(${admin}::boolean OR ${responsible(user)})`;
}
