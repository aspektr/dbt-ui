import { ensureDatabase, sql } from "../lib/db.ts";

try {
  await ensureDatabase();
  console.log("Catalog database migrations applied.");
} catch (error) {
  console.error("Catalog migration failed:", error.message);
  process.exitCode = 1;
} finally {
  await sql.end();
}
