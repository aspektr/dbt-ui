import type { ObjectReference } from "./reference";

export const DICTIONARY_CATEGORIES = [
  "row_count_bucket",
  "row_count_period",
  "steward",
  "owner",
  "tech_user",
  "criticality",
  "layer",
  "environment",
  "department",
  "domain",
  "entity",
  "process",
  "status",
  "raw_status",
  "source_system",
  "load_mode",
  "data_type",
  "column_type",
  "consumer_type",
] as const;

export type DictionaryCategory = (typeof DICTIONARY_CATEGORIES)[number];

export function dictionaryHasEmail(category: unknown) {
  return category === "owner" || category === "steward";
}

export type RegistrationForm = "datamart" | "raw";

export const OWNER_TYPES = { object: "Владелец объекта", system: "Владелец системы" } as const;
export type OwnerType = keyof typeof OWNER_TYPES;

export const REVIEW_ROLES = { owner: "Владелец", steward: "Стьюард данных" } as const;
export type ReviewRole = keyof typeof REVIEW_ROLES;
export function isStatus(category: unknown) {
  return category === "status" || category === "raw_status";
}

export type DictionaryValue = {
  id: string;
  category: DictionaryCategory;
  code: string;
  label: string;
  color?: string | null;
  database_name?: string | null;
  registration_form?: RegistrationForm | null;
  is_final?: boolean;
  review_roles?: ReviewRole[];
  owner_id?: string | null;
  owner_label?: string | null;
  owner_type?: OwnerType;
  email?: string | null;
  sort_order: number;
  is_active: boolean;
  is_system: boolean;
};

export const COLUMN_TEST_CODES = [
  "not_null",
  "unique",
  "accepted_values",
  "relationships",
  "dbt_utils.expression_is_true",
  "dbt_utils.at_least_one",
  "dbt_utils.not_constant",
  "dbt_utils.not_empty_string",
  "dbt_utils.cardinality_equality",
  "dbt_utils.not_null_proportion",
  "dbt_utils.not_accepted_values",
  "dbt_utils.relationships_where",
  "dbt_utils.sequential_values",
  "dbt_utils.accepted_range",
] as const;

export type CatalogTestCode = (typeof COLUMN_TEST_CODES)[number];

export const MODEL_TEST_CODES = [
  "dbt_utils.equal_rowcount",
  "dbt_utils.fewer_rows_than",
  "dbt_utils.equality",
  "dbt_utils.recency",
  "dbt_utils.mutually_exclusive_ranges",
  "dbt_utils.unique_combination_of_columns",
] as const;

export type CatalogModelTestCode = (typeof MODEL_TEST_CODES)[number];

export type CatalogModelTestInput = {
  code: CatalogModelTestCode;
  arguments?: Record<string, unknown>;
};

export type CatalogColumnInput = {
  id?: string;
  name: string;
  description: string;
  data_type_id: string | null;
  key_indicator_name?: string | null;
  column_type_id?: string | null;
  nullable: boolean;
  contains_pii: boolean;
  tests: Array<{
    code: CatalogTestCode;
    arguments?: Record<string, unknown>;
  }>;
};

export type CatalogConsumerInput = {
  consumer_id: string;
  name: string;
  type_id: string;
};

export type ConsumerDirectoryValue = {
  id: string;
  name: string;
  type_id: string;
  type: DictionaryValue;
  is_active: boolean;
};

export type CatalogObjectInput = {
  reference?: ObjectReference | null;
  source_system_id?: string | null;
  source_object?: string | null;
  source_name?: string | null;
  source_schema?: string | null;
  load_mode?: string | null;
  name: string;
  technical_name: string;
  description: string;
  row_count_bucket_id: string | null;
  row_count_period_id?: string | null;
  steward_id: string | null;
  owner_id: string | null;
  tech_user_id?: string | null;
  criticality_id?: string | null;
  layer_id: string | null;
  environment_id: string | null;
  department_id: string | null;
  domain_id: string | null;
  status_id: string | null;
  contains_pii: boolean;
  contains_confidential_data: boolean;
  entity_ids: string[];
  process_ids: string[];
  consumers: CatalogConsumerInput[];
  model_tests: CatalogModelTestInput[];
  columns: CatalogColumnInput[];
};

export type CatalogColumnRecord = CatalogColumnInput & {
  data_type: DictionaryValue | null;
  column_type_id: string | null;
  column_type: DictionaryValue | null;
};

export type ObjectAudit = {
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
};

export type CatalogObjectRecord = ObjectAudit & Omit<CatalogObjectInput, "columns"> & {
  row_count_period_id: string | null;
  tech_user_id: string | null;
  criticality_id: string | null;
  id: string;
  version: number;
  reference_values: DictionaryValue[];
  dictionaries: Partial<Record<DictionaryCategory, DictionaryValue>>;
  entities: DictionaryValue[];
  processes: DictionaryValue[];
  consumer_records: Array<CatalogConsumerInput & { id: string; type: DictionaryValue }>;
  columns: CatalogColumnRecord[];
};

export const DICTIONARY_LABELS: Record<DictionaryCategory, string> = {
  row_count_bucket: "Количество новых строк",
  row_count_period: "Периоды поступления строк",
  steward: "Стьюарды данных",
  owner: "Владельцы",
  tech_user: "Учетные записи airflow",
  criticality: "Критичность",
  layer: "Слои",
  environment: "Среды",
  department: "Технологический стек",
  domain: "Домены",
  entity: "Справочные сущности",
  process: "Бизнес-процессы",
  status: "Статусы витрин",
  raw_status: "Статусы сырых данных",
  source_system: "Системы-источники",
  load_mode: "Режимы загрузки",
  data_type: "Типы данных",
  column_type: "Типы колонок",
  consumer_type: "Типы потребителей",
};
