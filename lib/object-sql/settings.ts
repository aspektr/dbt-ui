import { sql } from "@/lib/db";

export async function sqlRowLimit(): Promise<number> {
  const [settings] = await sql<{ row_limit: number }[]>`SELECT row_limit FROM sql_settings WHERE singleton`;
  return settings.row_limit;
}
