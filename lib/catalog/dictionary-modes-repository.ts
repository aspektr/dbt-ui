import type postgres from "postgres";
import type { Account } from "@/lib/auth/session";
import { isLocalAdmin } from "@/lib/auth/local-admin";
import { ensureDatabase, sql } from "@/lib/db";
import type { DirectoryKey, DirectoryModes } from "./dictionary-modes";

export class FrozenDirectoryError extends Error {
  constructor() {
    super("Справочник заморожен. Изменять значения может только локальный администратор.");
  }
}

export async function getDirectoryModes(): Promise<DirectoryModes> {
  await ensureDatabase();
  const rows = await sql`SELECT directory, frozen FROM dictionary_modes`;
  return Object.fromEntries(rows.map(row => [row.directory, row.frozen]));
}

export async function setDirectoryMode(directory: DirectoryKey, frozen: boolean) {
  await ensureDatabase();
  await sql`INSERT INTO dictionary_modes (directory, frozen) VALUES (${directory}, ${frozen})
    ON CONFLICT (directory) DO UPDATE SET frozen = EXCLUDED.frozen`;
}

export async function checkDirectoryWrite(tx: postgres.TransactionSql, directory: DirectoryKey, user: Account) {
  if (isLocalAdmin(user)) return;
  // Materialize the default before locking so the first freeze also serializes with writers.
  await tx`INSERT INTO dictionary_modes (directory) VALUES (${directory}) ON CONFLICT DO NOTHING`;
  const [mode] = await tx`SELECT frozen FROM dictionary_modes WHERE directory = ${directory} FOR SHARE`;
  if (mode.frozen) throw new FrozenDirectoryError();
}
