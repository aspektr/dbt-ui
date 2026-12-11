import { NextResponse } from "next/server";
import { authorizedAccount } from "@/lib/auth/session";
import { sql } from "@/lib/db";
import { encrypt, field, InputError, listConnectors, validateEndpoint } from "@/lib/object-sql/connectors";

export async function POST(request: Request) {
  const user = await authorizedAccount(request, "editor");
  if (user instanceof NextResponse) return user;
  try {
    const body = await request.json();
    const endpoint = validateEndpoint(body.kind, field(body.endpoint, 512).trim());
    await sql`INSERT INTO sql_connectors (id,issuer,subject,name,kind,endpoint,username,secret)
      VALUES (${crypto.randomUUID()},${user.issuer},${user.subject},${field(body.name,120).trim()},
      ${body.kind},${endpoint},${field(body.username,256)},${encrypt(field(body.password,4096,true))})`;
    return Response.json(await listConnectors(user));
  } catch (error) {
    return Response.json({message: error instanceof InputError ? error.message : "Не удалось сохранить коннектор."}, {status:400});
  }
}
