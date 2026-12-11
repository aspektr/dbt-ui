import { parseDocument } from "yaml";
import { COLUMN_TEST_CODES, MODEL_TEST_CODES } from "./editor-types";
import type { CatalogObjectInput, ConsumerDirectoryValue, DictionaryCategory } from "./editor-types";
import type { DictionaryMap } from "./editor-client";
import { EMPTY, EMPTY_COLUMN } from "./object-defaults";

type Fields = Record<string, unknown>;
const scalarCategories = [
  "owner", "steward", "row_count_bucket", "row_count_period", "tech_user", "criticality",
  "layer", "environment", "department", "domain", "status",
] as const;

function mapping(value: unknown): value is Fields {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function named(value: unknown): value is Fields & { name: string } {
  return mapping(value) && typeof value.name === "string" && Boolean(value.name.trim());
}

export function readModels(text: string, raw = false): Array<Fields & { name: string }> {
  const doc = parseDocument(text, { prettyErrors: true });
  if (doc.errors.length) throw new Error(doc.errors[0].message);
  if (doc.warnings.length) throw new Error(doc.warnings[0].message);
  const root: unknown = doc.toJS({ maxAliasCount: 100 });
  if (raw) {
    if (!mapping(root) || !Array.isArray(root.sources) || !root.sources.length) throw new Error("Ожидается список sources.");
    return root.sources.flatMap((source: unknown) => {
      if (!named(source) || !Array.isArray(source.tables) || !source.tables.length) throw new Error("Укажите имя источника и список tables.");
      return source.tables.map((table: unknown) => {
        if (!named(table)) throw new Error("Укажите имя таблицы источника.");
        if (table.identifier != null && table.identifier !== table.name) throw new Error("Импорт таблицы с отдельным identifier пока не поддерживается.");
        return { ...table, source_name: source.name, source_schema: source.schema ?? source.name };
      });
    });
  }
  if (!mapping(root) || !Array.isArray(root.models) || !root.models.length) {
    throw new Error("Ожидается непустой список models.");
  }
  return root.models.map((model: unknown, index) => {
    if (!named(model)) throw new Error(`models[${index}]: требуется строковое имя модели (name).`);
    return model;
  });
}

export function importModel(
  model: Fields & { name: string }, dictionaries: DictionaryMap, directory: ConsumerDirectoryValue[], raw = false,
) {
  const warnings: string[] = [];
  const warn = (path: string, message: string) => warnings.push(`${path}: ${message}`);
  function unknownKeys(fields: Fields, allowed: readonly string[], path: string) {
    for (const key of Object.keys(fields)) {
      if (!allowed.includes(key)) warn(`${path}.${key}`, "поле пропущено");
    }
  }
  function object(value: unknown, path: string): Fields {
    if (mapping(value)) return value;
    if (value != null) warn(path, "ожидается набор полей");
    return {};
  }
  function list(value: unknown, path: string): unknown[] {
    if (Array.isArray(value)) return value;
    if (value != null) warn(path, "ожидается список");
    return [];
  }
  function string(value: unknown, path: string) {
    if (typeof value === "string") return value;
    if (value != null) warn(path, "ожидается строка");
    return "";
  }
  function flag(value: unknown, path: string) {
    if (typeof value === "boolean") return value;
    if (value != null) warn(path, "ожидается true или false");
    return false;
  }
  function metadata(fields: Fields, path: string, keys: string[]) {
    const config = object(fields.config, path + ".config");
    unknownKeys(config, ["meta", "tags"], path + ".config");
    const meta = { ...object(fields.meta, path + ".meta"), ...object(config.meta, path + ".config.meta") };
    unknownKeys(meta, keys, path + ".meta");
    return meta;
  }
  function resolve(category: DictionaryCategory, value: unknown, path: string) {
    if (value == null) return null;
    const code = mapping(value) ? value.code : value;
    const label = mapping(value) ? value.label : value;
    const active = dictionaries[category].filter(item => item.is_active && (category !== "owner" || item.owner_type === "object"));
    const matches = active.filter(item => item.code === code);
    const candidates = matches.length ? matches : active.filter(item => item.label === label);
    if (candidates.length === 1) return candidates[0].id;
    const detail = [code, label].filter(v => typeof v === "string");
    warn(path, `значение «${[...new Set(detail)].join(" / ") || "?"}» не сопоставлено со справочником`);
    return null;
  }
  function tests<T extends string>(fields: Fields, codes: readonly T[], path: string) {
    const result: { code: T; arguments: Fields }[] = [];
    for (const key of ["data_tests", "tests"]) {
      for (const [index, entry] of list(fields[key], path + "." + key).entries()) {
        const location = `${path}.${key}[${index}]`;
        const keys = mapping(entry) ? Object.keys(entry) : [];
        const name = typeof entry === "string" ? entry : keys.length === 1 ? keys[0] : undefined;
        const code = codes.find(item => item === name);
        if (!code || result.some(test => test.code === code)) {
          warn(location, `неподдерживаемый или повторный тест «${name ?? "?"}» пропущен`);
          continue;
        }
        const options = object(mapping(entry) ? entry[code] : null, location);
        // A configured test cannot be represented faithfully in the form (e.g. severity or where).
        if (["config", "name", "description"].some(k => Object.hasOwn(options, k))) {
          warn(location, `тест ${code} с дополнительными настройками пропущен`);
          continue;
        }
        const args = Object.hasOwn(options, "arguments") ? object(options.arguments, location + ".arguments") : options;
        const scalar = (v: unknown) => v === null || ["boolean", "number", "string"].includes(typeof v);
        if (Object.values(args).some(v => !(scalar(v) || (Array.isArray(v) && v.every(scalar)))) ||
            (args.combination_of_columns !== undefined && !Array.isArray(args.combination_of_columns))) {
          warn(location, `неподдерживаемые аргументы теста ${code}`);
          continue;
        }
        result.push({ code, arguments: args });
      }
    }
    return result;
  }

  const path = model.name;
  const commonKeys = ["name", "description", "config", "meta", "tests", "data_tests"];
  unknownKeys(model, [...commonKeys, "columns", ...(raw ? ["source_name", "source_schema", "identifier"] : [])], path);
  const meta = metadata(model, path, [...scalarCategories, "catalog_id", "display_name", "business_entities",
    "source_system", "source_object", "load_mode", "business_processes", "consumers", "pii", "contains_confidential_data"]);
  const columns = model.columns === undefined ? [] : model.columns;
  if (!Array.isArray(columns)) throw new Error(`${path}.columns: ожидается список колонок.`);
  const form: CatalogObjectInput = {
    ...EMPTY,
    technical_name: model.name,
    name: string(meta.display_name, path + ".meta.display_name"),
    description: string(model.description, path + ".description"),
    contains_confidential_data: flag(meta.contains_confidential_data, path + ".meta.contains_confidential_data"),
    model_tests: tests(model, MODEL_TEST_CODES, path),
    columns: columns.map((col: unknown, index) => {
      if (!named(col)) throw new Error(`${path}.columns[${index}]: требуется строковое имя колонки (name).`);
      const loc = path + ".columns." + col.name;
      unknownKeys(col, [...commonKeys, "data_type"], loc);
      const cm = metadata(col, loc, ["pii", "column_type", "key_indicator_name"]);
      return {
        ...EMPTY_COLUMN, name: col.name, description: string(col.description, loc + ".description"),
        data_type_id: resolve("data_type", col.data_type, loc + ".data_type"),
        column_type_id: resolve("column_type", cm.column_type, loc + ".meta.column_type"),
        key_indicator_name: string(cm.key_indicator_name, loc + ".meta.key_indicator_name") || null,
        contains_pii: flag(cm.pii, loc + ".meta.pii"), tests: tests(col, COLUMN_TEST_CODES, loc),
      };
    }),
  };
  form.contains_pii = flag(meta.pii, path + ".meta.pii") || form.columns.some(col => col.contains_pii);
  if (raw) {
    form.status_id = resolve("raw_status", meta.status, path + ".meta.status");
    form.source_name = string(model.source_name, "source.name");
    form.source_schema = string(model.source_schema, "source.schema");
    form.source_system_id = resolve("source_system", meta.source_system ?? form.source_name, path + ".meta.source_system");
    form.source_object = string(meta.source_object, path + ".meta.source_object");
    if (meta.load_mode != null) {
      const mode = dictionaries.load_mode.find(item => item.is_active && item.code === meta.load_mode);
      if (mode) form.load_mode = mode.code;
      else warn(path + ".meta.load_mode", "неизвестный или неактивный режим загрузки");
    }
    const indicator = dictionaries.column_type.find(value => value.code === "KI");
    for (const col of form.columns) {
      if (indicator && col.column_type_id === indicator.id) col.column_type_id = null;
      col.key_indicator_name = null;
    }
  }
  for (const category of scalarCategories) {
    if (raw && (category === "status" || category === "domain" || category === "owner")) continue;
    if (meta[category] != null) form[`${category}_id`] = resolve(category, meta[category], path + ".meta." + category);
  }
  for (const [key, category] of [["business_entities", "entity"], ["business_processes", "process"]] as const) {
    const loc = path + ".meta." + key;
    const ids = list(meta[key], loc).map(value => resolve(category, value, loc));
    form[`${category}_ids`] = [...new Set(ids.filter((id): id is string => id !== null))];
  }
  form.consumers = [];
  for (const [index, item] of list(meta.consumers, path + ".meta.consumers").entries()) {
    const loc = `${path}.meta.consumers[${index}]`;
    if (!named(item)) { warn(loc, "требуется имя потребителя"); continue; }
    const type = resolve("consumer_type", item.type, loc + ".type");
    const matches = directory.filter(c => c.is_active && c.name === item.name && c.type_id === type);
    if (matches.length !== 1) { warn(loc, `потребитель «${item.name}» не сопоставлен`); continue; }
    const consumer = matches[0];
    if (!form.consumers.some(c => c.consumer_id === consumer.id)) {
      form.consumers.push({ consumer_id: consumer.id, name: consumer.name, type_id: consumer.type_id });
    }
  }
  return { form, warnings };
}
