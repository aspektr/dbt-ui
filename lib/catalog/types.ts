import type { ObjectAudit } from "./editor-types";
export type CatalogSummary = {
  tables: {
    total: number;
    completed: number;
    failed: number;
    with_pii: number;
  };
  columns: {
    total: number;
    with_pii: number;
  };
  domains: number;
  entities: number;
  processes: number;
  last_profiled_at: string | null;
};

export type SortField = "relevance" | "name" | "row_count" | "profiled_at" | "favorites";
export type SortDirection = "asc" | "desc";

export type SearchRequest = {
  query: string;
  filters: {
    missing?: Array<keyof SearchFacets>;
    databases: string[];
    schemas: string[];
    domains: string[];
    owners: string[];
    contains_pii: string[];
    entities: string[];
    processes: string[];
    key_indicators?: string[];
    data_types: string[];
    stewards: string[];
    layers: string[];
    environments: string[];
    departments: string[];
    statuses: string[];
    raw_statuses: string[];
    source_systems: string[];
    criticalities: string[];
    consumers: string[];
    row_count: {
      min: number | null;
      max: number | null;
    };
  };
  sort: {
    field: SortField;
    direction: SortDirection;
  };
  page: {
    limit: number;
    offset: number;
  };
  include_facets: boolean;
};

export type TableHit = {
  contains_confidential_data?: boolean;
  id: string;
  database: string;
  schema: string;
  name: string;
  technical_name?: string;
  source_name?: string | null;
  source_system?: string | null;
  source_schema?: string | null;
  source_object?: string | null;
  load_mode?: string | null;
  qualified_name: string;
  description: string | null;
  domain: string | null;
  owner: string | null;
  tech_user?: string | null;
  criticality?: string | null;
  row_count: number | null;
  column_count: number | null;
  contains_pii: boolean;
  pii_classification: string;
  entities: Array<{
    name: string;
    description: string | null;
    confidence: number | null;
  }>;
  processes: Array<{
    name: string;
    description: string | null;
    confidence: number | null;
  }>;
  matched_fields: string[];
  score: number;
  profiled_at: string | null;
  source?: "snapshot" | "manual";
  object_id?: string;
  steward?: string | null;
  layer?: string | null;
  environment?: string | null;
  department?: string | null;
  status?: string | null;
  row_count_bucket?: string | null;
  row_count_period?: string | null;
  consumers?: string[];
};

export type TermsFacetValue = {
  value: string;
  label: string;
  count: number;
  selected: boolean;
};

export type TermsFacet = {
  type: "terms";
  missing_count: number;
  label: string;
  values: TermsFacetValue[];
};

export type RangeBucket = {
  from: number;
  to: number | null;
  label: string;
  count: number;
};

export type RowCountFacet = {
  type: "range";
  missing_count: number;
  label: string;
  min: number;
  max: number;
  selected_min: number | null;
  selected_max: number | null;
  buckets: RangeBucket[];
};

export type SearchFacets = {
  domains: TermsFacet;
  owners: TermsFacet;
  contains_pii: TermsFacet;
  entities: TermsFacet;
  processes: TermsFacet;
  key_indicators: TermsFacet;
  data_types: TermsFacet;
  stewards: TermsFacet;
  layers: TermsFacet;
  environments: TermsFacet;
  departments: TermsFacet;
  statuses: TermsFacet;
  raw_statuses: TermsFacet;
  source_systems: TermsFacet;
  criticalities: TermsFacet;
  consumers: TermsFacet;
  row_count: RowCountFacet;
};

export type SearchResponse = {
  items: TableHit[];
  total: number;
  page: {
    limit: number;
    offset: number;
  };
  facets: SearchFacets;
};

export type TablePii = {
  contains_pii: boolean;
  classification: string;
  description: string | null;
  confidence: number | null;
  review_status: string | null;
};

export type ColumnStatistics = {
  distinct_count: number | null;
  null_count: number | null;
  null_percentage: number | null;
  min_value: unknown;
  max_value: unknown;
};

export type TableColumn = {
  key_indicator_name?: string | null;
  column_type?: { code: string; label: string } | null;
  name: string;
  ordinal_position: number;
  data_type: string;
  nullable: boolean;
  default_value: string | null;
  description: string | null;
  entity_role: string | null;
  statistics: ColumnStatistics | null;
  pii: TablePii | null;
  tests?: Array<{ code: string; arguments: Record<string, unknown> }>;
};

export type TableDetails = {
  audit?: ObjectAudit;
  contains_confidential_data?: boolean;
  id: string;
  database: string;
  schema: string;
  name: string;
  technical_name?: string;
  source_name?: string | null;
  source_system?: string | null;
  source_schema?: string | null;
  source_object?: string | null;
  load_mode?: string | null;
  qualified_name: string;
  description: string | null;
  domain: string | null;
  owner: string | null;
  tech_user?: string | null;
  criticality?: string | null;
  row_count: number | null;
  profile_version: string | number | null;
  profiled_at: string | null;
  pii: TablePii | null;
  entities: Array<{
    name: string;
    description: string | null;
    confidence: number | null;
  }>;
  processes: Array<{
    name: string;
    description: string | null;
    confidence: number | null;
  }>;
  columns: TableColumn[];
  source?: "snapshot" | "manual";
  object_id?: string;
  steward?: string | null;
  layer?: string | null;
  environment?: string | null;
  department?: string | null;
  status?: string | null;
  row_count_bucket?: string | null;
  row_count_period?: string | null;
  consumers?: Array<{ name: string; type: string }>;
  model_tests?: Array<{ code: string; arguments: Record<string, unknown> }>;
};
