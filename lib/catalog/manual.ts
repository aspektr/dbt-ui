import { stringify } from "yaml";
import type { CatalogObjectRecord } from "@/lib/catalog/editor-types";
import type { TableDetails, TableHit } from "@/lib/catalog/types";

const bucketValues: Record<string, number> = {
  lt_10k: 9_999,
  "10k_100k": 99_999,
  "100k_1m": 999_999,
  "1m_10m": 9_999_999,
  "10m_50m": 49_999_999,
  "50m_100m": 99_999_999,
  gt_100m: 100_000_001,
};

function rowCount(record: CatalogObjectRecord) {
  const code = record.dictionaries.row_count_bucket?.code;
  return code ? (bucketValues[code] ?? null) : null;
}

export function recordToHit(record: CatalogObjectRecord): TableHit {
  return {
    id: record.id,
    object_id: record.id,
    source: "manual",
    ...(record.source_name ? {
      source_name: record.source_name,
      source_schema: record.source_schema,
      source_object: record.source_object,
      source_system: record.dictionaries.source_system?.label,
      load_mode: record.dictionaries.load_mode?.label ?? null,
    } : {}),
    database: "manual",
    schema: "catalog",
    name: record.name,
    technical_name: record.technical_name,
    qualified_name: record.name,
    description: record.description || null,
    domain: record.dictionaries.domain?.label ?? null,
    owner: record.dictionaries.owner?.label ?? null,
    tech_user: record.dictionaries.tech_user?.label ?? null,
    criticality: record.dictionaries.criticality?.label ?? null,
    row_count: rowCount(record),
    column_count: record.columns.length,
    contains_pii: record.contains_pii,
    contains_confidential_data: record.contains_confidential_data,
    pii_classification: record.contains_pii ? "pii" : "none",
    entities: record.entities.map((value) => ({ name: value.label, description: null, confidence: null })),
    processes: record.processes.map((value) => ({ name: value.label, description: null, confidence: null })),
    matched_fields: [],
    score: 0,
    profiled_at: record.updated_at,
    steward: record.dictionaries.steward?.label ?? null,
    layer: record.dictionaries.layer?.label ?? null,
    environment: record.dictionaries.environment?.label ?? null,
    department: record.dictionaries.department?.label ?? null,
    status: record.dictionaries.status?.label ?? null,
    row_count_bucket: record.dictionaries.row_count_bucket?.label ?? null,
    row_count_period: record.dictionaries.row_count_period?.label ?? null,
    consumers: record.consumer_records.map((consumer) => consumer.name),
  };
}

export function recordToDetails(record: CatalogObjectRecord): TableDetails {
  const hit = recordToHit(record);
  return {
    ...hit,
    audit: { created_by: record.created_by, updated_by: record.updated_by, created_at: record.created_at, updated_at: record.updated_at },
    profile_version: record.version,
    pii: {
      contains_pii: record.contains_pii,
      classification: record.contains_pii ? "pii" : "none",
      description: null,
      confidence: null,
      review_status: record.dictionaries.status?.label ?? null,
    },
    consumers: record.consumer_records.map((consumer) => ({
      name: consumer.name,
      type: consumer.type?.label ?? "",
    })),
    model_tests: record.model_tests.map((test) => ({
      code: test.code,
      arguments: test.arguments ?? {},
    })),
    columns: record.columns.map((column, index) => ({
      name: column.name,
      ordinal_position: index + 1,
      key_indicator_name: column.key_indicator_name ?? null,
      data_type: column.data_type?.label ?? "",
      column_type: column.column_type ? { code: column.column_type.code, label: column.column_type.label } : null,
      nullable: column.nullable,
      default_value: null,
      description: column.description || null,
      entity_role: null,
      statistics: null,
      pii: {
        contains_pii: column.contains_pii,
        classification: column.contains_pii ? "pii" : "none",
        description: null,
        confidence: null,
        review_status: null,
      },
      tests: column.tests.map((test) => ({
        code: test.code,
        arguments: test.arguments ?? {},
      })),
    })),
  };
}

export function recordToYaml(record: CatalogObjectRecord) {
  const dictionaryMeta = (category: keyof CatalogObjectRecord["dictionaries"]) => {
    const value = record.dictionaries[category];
    return value ? { code: value.code, label: value.label } : null;
  };
  const tag = (name: string, category: keyof CatalogObjectRecord["dictionaries"]) => {
    const code = record.dictionaries[category]?.code;
    return code ? `${name}:${code}` : null;
  };
  const dataSteward = record.dictionaries.steward?.label;
  const environmentCode = record.dictionaries.environment?.code;
  const layerCode = record.dictionaries.layer?.code;
  const tags = [
    tag("row_count", "row_count_bucket"),
    tag("row_count_period", "row_count_period"),
    tag("owner", "owner"),
    tag("tech_user", "tech_user"),
    tag("criticality", "criticality"),
    dataSteward ? `data_steward:${dataSteward}` : null,
    tag("layer", "layer"),
    tag("environment", "environment"),
    environmentCode && layerCode ? `path:${environmentCode}_${layerCode}` : null,
    tag("department", "department"),
    tag("domain", "domain"),
    tag("status", "status"),
    `pii:${record.contains_pii}`,
    `confidential:${record.contains_confidential_data}`,
  ].filter((value): value is string => value !== null);

  const model = {
    name: record.technical_name,
    ...(record.description ? { description: record.description } : {}),
    config: {
      tags,
      meta: {
        owner: record.dictionaries.owner?.code ?? null,
        catalog_id: record.id,
        display_name: record.name,
        row_count_bucket: dictionaryMeta("row_count_bucket"),
        row_count_period: dictionaryMeta("row_count_period"),
        tech_user: dictionaryMeta("tech_user"),
        criticality: dictionaryMeta("criticality"),
        steward: dictionaryMeta("steward"),
        layer: dictionaryMeta("layer"),
        environment: dictionaryMeta("environment"),
        department: dictionaryMeta("department"),
        ...(record.source_name ? {
          source_system: dictionaryMeta("source_system"),
          source_object: record.source_object,
          load_mode: record.load_mode,
        } : { domain: dictionaryMeta("domain") }),
        status: dictionaryMeta("status"),
        business_entities: record.entities.map((value) => ({
          code: value.code,
          label: value.label,
        })),
        business_processes: record.processes.map((value) => ({
          code: value.code,
          label: value.label,
        })),
        pii: record.contains_pii,
        contains_confidential_data: record.contains_confidential_data,
        consumers: record.consumer_records.map((consumer) => ({
          name: consumer.name,
          type: {
            code: consumer.type.code,
            label: consumer.type.label,
          },
        })),
      },
    },
    ...(record.model_tests.length
      ? {
          data_tests: record.model_tests.map((test) =>
            Object.keys(test.arguments ?? {}).length
              ? { [test.code]: test.arguments }
              : test.code,
          ),
        }
      : {}),
    columns: record.columns.map((column) => {
      return {
        name: column.name,
        ...(column.description ? { description: column.description } : {}),
        ...(column.data_type ? { data_type: column.data_type.code } : {}),
        config: {
          meta: {
            pii: column.contains_pii,
            ...(column.column_type ? { column_type: column.column_type.code } : {}),
            ...(column.key_indicator_name ? { key_indicator_name: column.key_indicator_name } : {}),
          },
        },
        ...(column.tests.length
          ? {
              data_tests: column.tests.map((test) =>
                Object.keys(test.arguments ?? {}).length
                  ? { [test.code]: test.arguments }
                  : test.code,
              ),
            }
          : {}),
      };
    }),
  };
  const resources = record.source_name
    ? { sources: [{ name: record.source_name, schema: record.source_schema, tables: [model] }] }
    : { models: [model] };
  return stringify({ version: 2, ...resources }, { lineWidth: 0 });
}
