import type { CatalogColumnInput } from "./editor-types";
import { EMPTY_COLUMN } from "./object-defaults";

export type MappingRow = {
  name: string;
  oracleType: string;
  comment: string;
  target: string | null;
};
export type FieldMapping = { schema: string; table: string; source: string; rows: MappingRow[] };

export function mergeMapping(columns: CatalogColumnInput[], rows: MappingRow[]) {
  const merged = [...columns];
  const positions = new Map(columns.map((column, index) => [column.name.trim().toLowerCase(), index]));
  if (positions.size !== columns.length) throw new Error("Устраните повторяющиеся имена колонок в редакторе объекта.");
  const names = new Set<string>();
  let updated = 0;
  for (const row of rows) {
    const name = row.name.trim().toLowerCase();
    if (names.has(name)) throw new Error(`Имена полей совпадают без учёта регистра: ${row.name}. Удалите лишнюю строку маппинга.`);
    names.add(name);
    if (!row.target) throw new Error("Выберите целевой тип для каждого поля.");
    const index = positions.get(name);
    if (index === undefined) {
      merged.push({ ...EMPTY_COLUMN, name: row.name, data_type_id: row.target, tests: [] });
    } else if (merged[index].data_type_id !== row.target) {
      merged[index] = { ...merged[index], data_type_id: row.target };
      updated++;
    }
  }
  return { columns: merged, added: merged.length - columns.length, updated };
}
