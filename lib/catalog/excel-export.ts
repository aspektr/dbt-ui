import ExcelJS from "exceljs";
import type { CatalogSelectionItem } from "@/lib/catalog/snapshot";

const MAX_CELL_LENGTH = 32_767;

function text(value: unknown) {
  if (value === null || value === undefined) return "";
  const result = typeof value === "string" ? value : String(value);
  return result.slice(0, MAX_CELL_LENGTH);
}

function json(value: unknown) {
  try {
    return text(JSON.stringify(value));
  } catch {
    return text(value);
  }
}

function displayValue(value: unknown) {
  if (value === null || value === undefined) return "";
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return typeof value === "string" ? text(value) : value;
  }
  return json(value);
}

function prepareWorksheet(worksheet: ExcelJS.Worksheet) {
  worksheet.views = [{ state: "frozen", ySplit: 1 }];
  worksheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: worksheet.columnCount },
  };
  worksheet.getRow(1).font = { bold: true };
  worksheet.getRow(1).alignment = { vertical: "middle", wrapText: true };
  worksheet.eachRow((row, rowNumber) => {
    if (rowNumber > 1) row.alignment = { vertical: "top", wrapText: true };
  });
}

function tableIdentity(selection: CatalogSelectionItem) {
  return {
    id: selection.item.object_id ?? selection.item.id,
    name: selection.item.name,
    technicalName: selection.item.technical_name ?? "",
  };
}

export async function buildCatalogWorkbook(selection: CatalogSelectionItem[]) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "DBT-UI";
  workbook.created = new Date();

  const tables = workbook.addWorksheet("Витрины");
  tables.columns = [
    { header: "ID", key: "id", width: 38 },
    { header: "Источник", key: "source", width: 14 },
    { header: "Database", key: "database", width: 20 },
    { header: "Schema", key: "schema", width: 20 },
    { header: "Название", key: "name", width: 28 },
    { header: "Техническое имя", key: "technical_name", width: 28 },
    { header: "Полное имя", key: "qualified_name", width: 36 },
    { header: "Описание", key: "description", width: 50 },
    { header: "Система-источник", key: "source_system", width: 24 },
    { header: "Объект в источнике", key: "source_object", width: 28 },
    { header: "Имя dbt source", key: "source_name", width: 24 },
    { header: "Физическая схема", key: "source_schema", width: 24 },
    { header: "Режим загрузки", key: "load_mode", width: 28 },
    { header: "Домен", key: "domain", width: 24 },
    { header: "Владелец", key: "owner", width: 24 },
    { header: "Учетная запись airflow (tech_user)", key: "tech_user", width: 36 },
    { header: "Критичность", key: "criticality", width: 36 },
    { header: "Стьюард", key: "steward", width: 24 },
    { header: "Слой", key: "layer", width: 16 },
    { header: "Среда", key: "environment", width: 16 },
    { header: "Технологический стек", key: "department", width: 24 },
    { header: "Статус", key: "status", width: 18 },
    { header: "Количество новых строк", key: "row_count", width: 24 },
    { header: "Диапазон новых строк", key: "row_count_bucket", width: 24 },
    { header: "Период поступления", key: "row_count_period", width: 24 },
    { header: "Количество колонок", key: "column_count", width: 20 },
    { header: "Содержит PII", key: "contains_pii", width: 16 },
    { header: "Конфиденциальные данные", key: "contains_confidential_data", width: 28 },
    { header: "Классификация PII", key: "pii_classification", width: 20 },
    { header: "Бизнес-сущности", key: "entities", width: 32 },
    { header: "Бизнес-процессы", key: "processes", width: 32 },
    { header: "Потребители", key: "consumers", width: 32 },
    { header: "Версия", key: "version", width: 12 },
    { header: "Актуализировано (UTC)", key: "profiled_at", width: 24 },
  ];

  for (const { item, details } of selection) {
    tables.addRow({
      id: item.object_id ?? item.id,
      source: item.source === "manual" ? "PostgreSQL" : "Snapshot",
      database: item.database,
      schema: item.schema,
      name: text(item.name),
      technical_name: text(item.technical_name),
      source_system: text(item.source_system),
      source_object: text(item.source_object),
      source_name: text(item.source_name),
      source_schema: text(item.source_schema),
      load_mode: text(item.load_mode),
      qualified_name: text(item.qualified_name),
      description: text(item.description),
      domain: text(item.domain),
      owner: text(item.owner),
      tech_user: text(item.tech_user),
      criticality: text(item.criticality),
      steward: text(item.steward),
      layer: text(item.layer),
      environment: text(item.environment),
      department: text(item.department),
      status: text(item.status),
      row_count: item.row_count ?? "",
      row_count_bucket: text(item.row_count_bucket),
      row_count_period: text(item.row_count_period ?? "Не выбрано"),
      column_count: item.column_count ?? details?.columns.length ?? "",
      contains_pii: item.contains_pii,
      contains_confidential_data: item.contains_confidential_data ?? false,
      pii_classification: text(item.pii_classification),
      entities: text(item.entities.map((entity) => entity.name).join("; ")),
      processes: text(item.processes.map((process) => process.name).join("; ")),
      consumers: text(item.consumers?.join("; ")),
      version: displayValue(details?.profile_version),
      profiled_at: text(item.profiled_at),
    });
  }
  prepareWorksheet(tables);

  const columns = workbook.addWorksheet("Колонки");
  columns.columns = [
    { header: "ID витрины", key: "table_id", width: 38 },
    { header: "Витрина", key: "table_name", width: 28 },
    { header: "Техническое имя", key: "technical_name", width: 28 },
    { header: "Порядок", key: "ordinal_position", width: 12 },
    { header: "Колонка", key: "column_name", width: 28 },
    { header: "Описание", key: "description", width: 50 },
    { header: "Тип данных", key: "data_type", width: 20 },
    { header: "Название ключевого показателя", key: "key_indicator_name", width: 38 },
    { header: "Тип колонки", key: "column_type", width: 32 },
    { header: "Nullable", key: "nullable", width: 12 },
    { header: "Default", key: "default_value", width: 24 },
    { header: "Роль сущности", key: "entity_role", width: 24 },
    { header: "Содержит PII", key: "contains_pii", width: 16 },
    { header: "Классификация PII", key: "pii_classification", width: 20 },
    { header: "Distinct", key: "distinct_count", width: 14 },
    { header: "Null count", key: "null_count", width: 14 },
    { header: "Null %", key: "null_percentage", width: 12 },
    { header: "Min", key: "min_value", width: 20 },
    { header: "Max", key: "max_value", width: 20 },
  ];

  for (const selected of selection) {
    const identity = tableIdentity(selected);
    for (const column of selected.details?.columns ?? []) {
      columns.addRow({
        table_id: identity.id,
        table_name: text(identity.name),
        technical_name: text(identity.technicalName),
        ordinal_position: column.ordinal_position,
        column_name: text(column.name),
        description: text(column.description),
        data_type: text(column.data_type),
        key_indicator_name: text(column.key_indicator_name),
        column_type: text(column.column_type ? `${column.column_type.code} — ${column.column_type.label}` : ""),
        nullable: column.nullable,
        default_value: text(column.default_value),
        entity_role: text(column.entity_role),
        contains_pii: column.pii?.contains_pii ?? false,
        pii_classification: text(column.pii?.classification),
        distinct_count: column.statistics?.distinct_count ?? "",
        null_count: column.statistics?.null_count ?? "",
        null_percentage: column.statistics?.null_percentage ?? "",
        min_value: displayValue(column.statistics?.min_value),
        max_value: displayValue(column.statistics?.max_value),
      });
    }
  }
  prepareWorksheet(columns);

  const tests = workbook.addWorksheet("Тесты");
  tests.columns = [
    { header: "ID витрины", key: "table_id", width: 38 },
    { header: "Витрина", key: "table_name", width: 28 },
    { header: "Техническое имя", key: "technical_name", width: 28 },
    { header: "Уровень", key: "level", width: 12 },
    { header: "Колонка", key: "column_name", width: 28 },
    { header: "Код теста", key: "test_code", width: 40 },
    { header: "Аргументы JSON", key: "arguments", width: 60 },
  ];

  for (const selected of selection) {
    const identity = tableIdentity(selected);
    for (const test of selected.details?.model_tests ?? []) {
      tests.addRow({
        table_id: identity.id,
        table_name: text(identity.name),
        technical_name: text(identity.technicalName),
        level: "model",
        column_name: "",
        test_code: test.code,
        arguments: json(test.arguments),
      });
    }
    for (const column of selected.details?.columns ?? []) {
      for (const test of column.tests ?? []) {
        tests.addRow({
          table_id: identity.id,
          table_name: text(identity.name),
          technical_name: text(identity.technicalName),
          level: "column",
          column_name: text(column.name),
          test_code: test.code,
          arguments: json(test.arguments),
        });
      }
    }
  }
  prepareWorksheet(tests);

  const consumers = workbook.addWorksheet("Потребители");
  consumers.columns = [
    { header: "ID витрины", key: "table_id", width: 38 },
    { header: "Витрина", key: "table_name", width: 28 },
    { header: "Техническое имя", key: "technical_name", width: 28 },
    { header: "Потребитель", key: "consumer_name", width: 32 },
    { header: "Тип потребителя", key: "consumer_type", width: 24 },
  ];

  for (const selected of selection) {
    const identity = tableIdentity(selected);
    const tableConsumers = selected.details?.consumers
      ?? selected.item.consumers?.map((name) => ({ name, type: "" }))
      ?? [];
    for (const consumer of tableConsumers) {
      consumers.addRow({
        table_id: identity.id,
        table_name: text(identity.name),
        technical_name: text(identity.technicalName),
        consumer_name: text(consumer.name),
        consumer_type: text(consumer.type),
      });
    }
  }
  prepareWorksheet(consumers);

  return workbook.xlsx.writeBuffer();
}
