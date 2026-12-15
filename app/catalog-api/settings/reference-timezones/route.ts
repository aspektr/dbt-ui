import { NextResponse } from "next/server";
import { isLocalAdmin } from "@/lib/auth/local-admin";
import { authorizedAccount } from "@/lib/auth/session";
import { referenceTimezones } from "@/lib/catalog/reference-timezone-settings";
import { validateTimezone } from "@/lib/catalog/reference-timezones";
import { ensureDatabase, sql } from "@/lib/db";

export async function GET() {
  return NextResponse.json(await referenceTimezones());
}

export async function PATCH(request: Request) {
  const user = await authorizedAccount(request, "editor");
  if (user instanceof NextResponse) return user;
  if (!isLocalAdmin(user)) return NextResponse.json({ message: "Требуются права локального администратора." }, { status: 403 });
  const input = await request.json().catch(() => null);
  let schedule_timezone: string, ready_timezone: string;
  try {
    schedule_timezone = validateTimezone(input?.schedule_timezone);
    ready_timezone = validateTimezone(input?.ready_timezone);
  } catch (error) {
    return NextResponse.json({ message: (error as Error).message }, { status: 400 });
  }
  await ensureDatabase();
  await sql`UPDATE reference_timezone_settings SET schedule_timezone = ${schedule_timezone}, ready_timezone = ${ready_timezone} WHERE singleton`;
  return NextResponse.json({ schedule_timezone, ready_timezone });
}
