import type { CatalogColumnInput, CatalogObjectInput } from "./editor-types";

export const EMPTY: CatalogObjectInput = {
  name: "",
  technical_name: "",
  description: "",
  row_count_bucket_id: null,
  row_count_period_id: null,
  steward_id: null,
  owner_id: null,
  tech_user_id: null,
  criticality_id: null,
  layer_id: null,
  environment_id: null,
  department_id: null,
  domain_id: null,
  status_id: "status-planned",
  contains_pii: false,
  contains_confidential_data: false,
  entity_ids: [],
  process_ids: [],
  consumers: [],
  model_tests: [],
  columns: [],
};

export const EMPTY_COLUMN: CatalogColumnInput = {
  name: "",
  description: "",
  data_type_id: null,
  column_type_id: null,
  nullable: true,
  contains_pii: false,
  tests: [],
};
