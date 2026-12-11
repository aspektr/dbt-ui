import { NextResponse } from "next/server";
import { isLocalAdmin } from "@/lib/auth/local-admin";
import { authorizedAccount } from "@/lib/auth/session";
import { sql } from "@/lib/db";

export async function POST(request: Request) {
  const user = await authorizedAccount(request, "editor");
  if (user instanceof NextResponse) return user;
  if (!isLocalAdmin(user)) return Response.json({message:"Требуются права локального администратора."}, {status:403});

  const body = await request.json().catch(() => null);
  const limit = body?.rowLimit;
  if (!Number.isInteger(limit) || limit < 1 || limit > 2147483647) {
    return Response.json({message:"Введите целое число от 1 до 2147483647."}, {status:400});
  }
  await sql`UPDATE sql_settings SET row_limit=${limit} WHERE singleton`;
  return Response.json({rowLimit:limit});
}
