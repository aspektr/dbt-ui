import { sqlRowLimit } from "@/lib/object-sql/settings";
import { NextResponse } from "next/server";
import { authorizedAccount } from "@/lib/auth/session";
import { sql } from "@/lib/db";
import { field, InputError, listConnectors } from "@/lib/object-sql/connectors";
import { execute } from "@/lib/object-sql/execute";
import type { Connector, QueryResult } from "@/lib/object-sql/types";

export async function POST(request: Request, context: {params:Promise<{id:string}>}) {
  const user = await authorizedAccount(request, "editor");
  if (user instanceof NextResponse) return user;
  const {id} = await context.params;
  try {
    const [object] = await sql`SELECT id FROM catalog_objects WHERE id=${id} AND deleted_at IS NULL`;
    if (!object) return Response.json({message:"Объект не найден."},{status:404});
    const body = await request.json();
    const owned = sql`q.issuer=${user.issuer} AND q.subject=${user.subject}`;
    if (body.action === "list") {
      const queries = await sql`SELECT q.id,q.name FROM object_queries q
        WHERE q.object_id=${id} AND ${owned} ORDER BY q.updated_at DESC,q.id`;
      return Response.json({connectors:await listConnectors(user),queries});
    }
    if (body.action === "open") {
      const [query] = await sql`SELECT q.id,coalesce(q.connector::text, '') AS connector,q.statement,q.comment,q.name,q.result FROM object_queries q
        WHERE q.object_id=${id} AND q.id=${body.id} AND ${owned}`;
      if (!query) throw new InputError("Запрос не найден.");
      const limit = await sqlRowLimit();
      if (query.result && query.result.rows.length > limit) {
        query.result = {...query.result, rows:query.result.rows.slice(0, limit), truncated:true};
      }
      return Response.json(query);
    }
    if (body.action === "delete") {
      const removed = await sql`DELETE FROM object_queries q WHERE q.id=${body.id} AND q.object_id=${id} AND ${owned}`;
      if (!removed.count) throw new InputError("Запрос не найден.");
      return Response.json({id:body.id});
    }
    const [connector] = await sql<(Connector & {secret:string})[]>`SELECT c.* FROM sql_connectors c WHERE c.id=${body.connector} AND c.issuer=${user.issuer} AND c.subject=${user.subject}`;
    if (!connector) throw new InputError("Коннектор не найден.");
    const statement = field(body.statement,64000);
    const limit = await sqlRowLimit();
    if (body.action === "run") return Response.json(await execute(connector, statement.trim().replace(/;$/, ""), limit));
    if (body.action !== "save") throw new InputError("Неизвестное действие.");
    const name = field(body.name,120).trim();
    const comment = field(body.comment,8000,true);
    const snapshot: QueryResult | null = body.result;
    if (snapshot !== null && (!Array.isArray(snapshot?.columns) || !snapshot.columns.every(c => typeof c === "string")
      || !Array.isArray(snapshot.rows) || typeof snapshot.truncated !== "boolean"
      || !snapshot.rows.every(row => Array.isArray(row) && row.length === snapshot.columns.length && row.every(v => v === null || typeof v === "string"))
      || Buffer.byteLength(JSON.stringify(snapshot)) > 1048576)) throw new InputError("Некорректный результат.");
    if (snapshot && snapshot.rows.length > limit) {
      throw new InputError(`Текущий лимит — ${limit} строк. Выполните запрос повторно перед сохранением.`);
    }
    const stored = snapshot === null ? null : sql.json(snapshot);
    const queryId = body.id || crypto.randomUUID();
    if (body.id) {
      const changed = await sql`UPDATE object_queries q SET connector=${connector.id}, name=${name}, statement=${statement},
        comment=${comment}, result=${stored},updated_at=now()
        WHERE q.id=${queryId} AND q.object_id=${id} AND ${owned}`;
      if (!changed.count) throw new InputError("Запрос не найден.");
    } else {
      await sql`INSERT INTO object_queries (id,object_id,issuer,subject,connector,name,statement,comment,result)
        VALUES (${queryId},${id},${user.issuer},${user.subject},${connector.id},${name},${statement},${comment},${stored})`;
    }
    return Response.json({id:queryId,name});
  } catch (error) {
    return Response.json({message:error instanceof InputError ? error.message : "Не удалось выполнить действие. Проверьте SQL и подключение."},{status:400});
  }
}
