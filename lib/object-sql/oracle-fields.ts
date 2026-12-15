import { createHash } from "node:crypto";
import { field, InputError } from "./connectors";
import { withOracleConnection } from "./execute";
import type { Connector } from "./types";
import type { FieldMapping } from "@/lib/catalog/field-mapping";

function identifier(value: unknown) {
  const name = field(value, 130).trim();
  return name.startsWith('"') && name.endsWith('"') ? name.slice(1, -1) : name.toUpperCase();
}

export async function readOracleFields(connector: Connector & {secret: string}, schema: string, table: string): Promise<FieldMapping> {
  const owner = identifier(schema);
  const object = identifier(table);
  return withOracleConnection(connector, async connection => {
    const result = await connection.execute<[string, string, string | null]>(`
      SELECT c.column_name,
        CASE
          WHEN c.data_type IN ('CHAR','VARCHAR2') THEN c.data_type || '(' || c.char_length ||
            CASE c.char_used WHEN 'C' THEN ' CHAR)' ELSE ' BYTE)' END
          WHEN c.data_type IN ('NCHAR','NVARCHAR2') THEN c.data_type || '(' || c.char_length || ')'
          WHEN c.data_type = 'RAW' THEN 'RAW(' || c.data_length || ')'
          WHEN c.data_type = 'NUMBER' AND (c.data_precision IS NOT NULL OR c.data_scale IS NOT NULL)
            THEN 'NUMBER(' || NVL(TO_CHAR(c.data_precision), '*') || ',' || NVL(c.data_scale, 0) || ')'
          WHEN c.data_type = 'FLOAT' AND c.data_precision IS NOT NULL THEN 'FLOAT(' || c.data_precision || ')'
          ELSE c.data_type END,
        cc.comments
      FROM all_tab_columns c
      LEFT JOIN all_col_comments cc ON cc.owner=c.owner AND cc.table_name=c.table_name AND cc.column_name=c.column_name
      WHERE c.owner=:owner AND c.table_name=:object
      ORDER BY c.column_id`, { owner, object });
    if (!result.rows?.length) throw new InputError("Поля не найдены. Проверьте схему, имя объекта и права в Oracle.");
    const source = createHash("sha256").update(JSON.stringify([connector.endpoint, owner, object])).digest("hex");
    return { schema, table, source, rows: result.rows.map(([name, oracleType, comment]) =>
      ({ name, oracleType, comment: comment ?? "", target: null })) };
  });
}
