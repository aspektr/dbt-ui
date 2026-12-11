import { NextResponse } from "next/server";
import { authorizedAccount } from "@/lib/auth/session";
import { sql } from "@/lib/db";
import { encrypt, field, InputError, listConnectors, validateEndpoint } from "@/lib/object-sql/connectors";

export async function POST(request: Request) {
  const user = await authorizedAccount(request, "editor");
  if (user instanceof NextResponse) return user;
  try {
    const body = await request.json();
    const owned = sql`issuer=${user.issuer} AND subject=${user.subject}`;
    if (body.action === "delete") {
      const removed = await sql`DELETE FROM sql_connectors WHERE id=${body.id} AND ${owned}`;
      if (!removed.count) throw new InputError("Коннектор не найден.");
    } else {
      const endpoint = validateEndpoint(body.kind, field(body.endpoint, 512).trim());
      const name = field(body.name,120).trim();
      const username = field(body.username,256);
      const password = field(body.password,4096,true);
      if (body.action === "edit") {
        const secret = password ? encrypt(password) : null;
        const updated = await sql`UPDATE sql_connectors SET kind=${body.kind}, endpoint=${endpoint}, name=${name},
          username=${username}, secret=coalesce(${secret},secret) WHERE id=${body.id} AND ${owned}`;
        if (!updated.count) throw new InputError("Коннектор не найден.");
      } else if (body.action == null) {
        await sql`INSERT INTO sql_connectors (id,issuer,subject,name,kind,endpoint,username,secret)
          VALUES (${crypto.randomUUID()},${user.issuer},${user.subject},${name},${body.kind},${endpoint},${username},${encrypt(password)})`;
      } else throw new InputError("Неизвестное действие.");
    }
    return Response.json(await listConnectors(user));
  } catch (error) {
    return Response.json({message: error instanceof InputError ? error.message : "Не удалось сохранить коннектор."}, {status:400});
  }
}
