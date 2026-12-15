import { NextResponse } from "next/server";
import { authorizedAccount } from "@/lib/auth/session";
import type { FieldMapping } from "@/lib/catalog/field-mapping";
import { sql } from "@/lib/db";
import { field, InputError } from "@/lib/object-sql/connectors";
import { readOracleFields } from "@/lib/object-sql/oracle-fields";
import type { Connector } from "@/lib/object-sql/types";

function parseMapping(value: FieldMapping | null): FieldMapping | null {
  if (value === null) return null;
  if (!value || !Array.isArray(value.rows) || value.rows.length > 4096
      || !/^[a-f0-9]{64}$/.test(field(value.source, 64))) throw new InputError("Некорректный маппинг.");
  const rows = value.rows.map(row => ({
    name: field(row.name, 128), oracleType: field(row.oracleType, 256),
    comment: field(row.comment, 4000, true), target: row.target === null ? null : field(row.target, 256),
  }));
  return { schema: field(value.schema, 130), table: field(value.table, 130), source: value.source, rows };
}

export async function POST(request: Request, context: {params: Promise<{id: string}>}) {
  const user = await authorizedAccount(request, "editor");
  if (user instanceof NextResponse) return user;
  const { id } = await context.params;
  try {
    const [object] = await sql`SELECT id FROM catalog_objects WHERE id=${id} AND deleted_at IS NULL`;
    if (!object) return Response.json({ message: "Объект не найден." }, { status: 404 });
    const body = await request.json();
    if (body.action === "open") {
      const [saved] = await sql`SELECT version, mapping FROM object_field_mappings WHERE object_id=${id}`;
      const connectors = await sql`SELECT id, name FROM sql_connectors WHERE
        issuer=${user.issuer} AND subject=${user.subject} AND kind='oracle' ORDER BY name,id`;
      return Response.json({ mapping: saved?.mapping ?? null, version: saved?.version ?? null, connectors });
    }
    if (body.action === "fetch") {
      const [connector] = await sql<(Connector & { secret: string })[]>`SELECT * FROM sql_connectors WHERE
        id=${body.connector} AND issuer=${user.issuer} AND subject=${user.subject} AND kind='oracle'`;
      if (!connector) throw new InputError("Коннектор Oracle не найден.");
      return Response.json(await readOracleFields(connector, field(body.schema, 130).trim(), field(body.table, 130).trim()));
    }
    if (body.action !== "save") throw new InputError("Неизвестное действие.");
    const mapping = parseMapping(body.mapping);
    const targets = [...new Set(mapping?.rows.flatMap(row => row.target ? [row.target] : []))];
    if (targets.length) {
      const valid = await sql`SELECT id FROM dictionary_values WHERE category='data_type' AND is_active AND id IN ${sql(targets)}`;
      if (valid.length !== targets.length) throw new InputError("Выберите действующие целевые типы данных.");
    }
    const version = crypto.randomUUID();
    const snapshot = mapping ? sql.json(mapping) : null;
    const changed = body.version === null
      ? await sql`INSERT INTO object_field_mappings (object_id, version, mapping) VALUES (${id}, ${version}, ${snapshot})
          ON CONFLICT DO NOTHING`
      : await sql`UPDATE object_field_mappings SET version=${version}, mapping=${snapshot}
          WHERE object_id=${id} AND version=${body.version}`;
    if (!changed.count) return Response.json({ message: "Маппинг уже изменён другим редактором. Откройте карточку заново." }, { status: 409 });
    return Response.json({ version });
  } catch (error) {
    return Response.json({ message: error instanceof InputError ? error.message : "Не удалось выполнить действие. Проверьте подключение и повторите попытку." }, { status: 400 });
  }
}
