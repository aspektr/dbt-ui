import { ensureDatabase, sql } from "@/lib/db";
import type { ReferenceTimezones } from "./reference-timezones";

export async function referenceTimezones(db: typeof sql | import("postgres").TransactionSql = sql) {
  if (db === sql) await ensureDatabase();
  const [settings] = await db<ReferenceTimezones[]>`SELECT schedule_timezone, ready_timezone FROM reference_timezone_settings WHERE singleton`;
  return settings;
}
