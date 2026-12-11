import { checkDirectoryWrite } from "./dictionary-modes-repository";
import type { Account } from "@/lib/auth/session";
import { ensureDatabase, sql } from "@/lib/db";
import { SYSTEM_LINKS, type SystemLink, type SystemLinkCode } from "./system-links";

export async function listSystemLinks(): Promise<SystemLink[]> {
  await ensureDatabase();
  const rows = await sql`SELECT code, url FROM system_links`;
  return SYSTEM_LINKS.map(({ code }) => ({ code, url: rows.find((row) => row.code === code)?.url ?? null }));
}

export async function updateSystemLink(code: SystemLinkCode, url: string | null, user: Account): Promise<SystemLink> {
  await ensureDatabase();
  return sql.begin(async tx => {
    await checkDirectoryWrite(tx, "links", user);
    const [row] = await tx`UPDATE system_links SET url = ${url}, updated_at = now() WHERE code = ${code} RETURNING code, url`;
    if (!row) throw new Error("not_found");
    return { code, url: row.url };
  });
}
