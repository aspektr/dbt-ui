import fs from "node:fs";
import path from "node:path";
import type {
  CatalogSummary,
  SearchFacets,
  SearchRequest,
  SearchResponse,
  SortField,
  TableDetails,
  TableHit,
  TermsFacet,
  TermsFacetValue,
  RowCountFacet,
} from "@/lib/catalog/types";

type Snapshot = {
  generated_at: string;
  summary: CatalogSummary;
  hits: TableHit[];
  tables: Record<string, TableDetails>;
};

export type CatalogSelectionItem = {
  item: TableHit;
  details: TableDetails | null;
};

let cached: Snapshot | null = null;

function snapshotPath() {
  return path.join(process.cwd(), "data", "catalog-snapshot.json");
}

function loadSnapshot(): Snapshot {
  if (cached) return cached;
  const p = snapshotPath();
  const raw = fs.readFileSync(p, "utf-8");
  cached = JSON.parse(raw) as Snapshot;
  return cached;
}

function makeTermsFacet(
  label: string,
  values: Array<{ value: string | boolean; label?: string; count: number }>,
  selected: Array<string | boolean>,
  missing_count: number,
): TermsFacet {
  const normalized: TermsFacetValue[] = values
    .map((v) => ({
      value: v.value as unknown as string,
      label: v.label ?? String(v.value),
      count: v.count,
      selected: selected.includes(v.value),
    }))
    .sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      return a.label.localeCompare(b.label, "ru-RU");
    });

  return {
    type: "terms",
    missing_count,
    label,
    values: normalized,
  };
}

function clampNonNegative(n: number | null) {
  if (n === null) return null;
  if (!Number.isFinite(n)) return null;
  return Math.max(0, n);
}

function toMillis(iso: string | null) {
  if (!iso) return null;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : null;
}

function scoreItem(item: TableHit, query: string, details?: TableDetails) {
  const q = query.trim().toLowerCase();
  if (!q) return 0;
  const hay = [
    item.name,
    item.technical_name ?? "",
    item.qualified_name,
    item.database,
    item.schema,
    item.description ?? "",
    item.domain ?? "",
    item.owner ?? "",
    item.steward ?? "",
    item.layer ?? "",
    item.environment ?? "",
    item.department ?? "",
    item.status ?? "",
    ...(item.consumers ?? []),
    ...item.entities.flatMap((e) => [e.name, e.description ?? ""]),
    ...item.processes.flatMap((p) => [p.name, p.description ?? ""]),
    ...(details?.columns.flatMap((column) => [
      column.name,
      column.description ?? "",
      column.data_type,
    ]) ?? []),
  ]
    .join("\n")
    .toLowerCase();
  if (!hay.includes(q)) return 0;
  // Very small relevance heuristic: prefer object name matches.
  let s = 1;
  if (item.name.toLowerCase().includes(q)) s += 3;
  if ((item.description ?? "").toLowerCase().includes(q)) s += 2;
  return s;
}

type TermKey = Exclude<keyof SearchFacets, "row_count">;
type RawValue = string | boolean | null | undefined;

const facetSources = {
  domains: (item) => [item.domain],
  owners: (item) => [item.owner],
  stewards: (item) => [item.steward],
  layers: (item) => [item.layer],
  environments: (item) => [item.environment],
  departments: (item) => [item.department],
  statuses: (item) => [item.source_name ? null : item.status],
  raw_statuses: (item) => [item.source_name ? item.status : null],
  source_systems: (item) => [item.source_system],
  criticalities: (item) => [item.criticality],
  contains_pii: (item) => [item.contains_pii],
  consumers: (item) => item.consumers ?? [],
  entities: (item) => item.entities.map(e => e.name),
  processes: (item) => item.processes.map(p => p.name),
  key_indicators: (_item, detail) => detail?.columns.filter(c => c.column_type?.code === "KI").map(c => c.key_indicator_name) ?? [],
  data_types: (_item, detail) => detail?.columns.map(c => c.data_type) ?? [],
} satisfies Record<TermKey, (item: TableHit, detail?: TableDetails) => RawValue[]>;

const termKeys = Object.keys(facetSources) as TermKey[];

function facetData(key: TermKey, item: TableHit, detail?: TableDetails) {
  const raw: RawValue[] = facetSources[key](item, detail);
  const filled = raw.filter((v): v is string | boolean =>
    typeof v === "boolean" || (typeof v === "string" && v.trim().length > 0));
  return {
    values: new Set(filled),
    missing: filled.length === 0 || (key === "data_types" && filled.length < raw.length),
  };
}

function applyFilters(
  items: TableHit[],
  req: SearchRequest,
  details: Record<string, TableDetails> = loadSnapshot().tables,
) {
  const f = req.filters;
  const min = clampNonNegative(f.row_count.min);
  const max = clampNonNegative(f.row_count.max);

  const missing = new Set(f.missing);
  const activeKeys = termKeys.filter(key => f[key]?.length || missing.has(key));

  return items.filter((it) => {
    if (req.query.trim() && scoreItem(it, req.query, details[it.object_id ?? it.qualified_name]) === 0) return false;
    if (f.databases.length && !f.databases.includes(it.database)) return false;
    if (f.schemas.length && !f.schemas.includes(it.schema)) return false;
    for (const key of activeKeys) {
      const data = facetData(key, it, details[it.object_id ?? it.qualified_name]);
      if (missing.has(key) && data.missing) continue;
      const selected = f[key] ?? [];
      if (!selected.length) return false;
      const matches = (value: string) => data.values.has(key === "contains_pii" ? String(value) === "true" : value);
      const multi = key === "entities" || key === "processes" || key === "consumers" || key === "data_types" || key === "key_indicators";
      if (!(multi ? selected.every(matches) : selected.some(matches))) return false;
    }

    const rc = it.row_count;
    if (missing.has("row_count")) return rc == null;
    if (min !== null) {
      if (rc == null) return false;
      if (rc < min) return false;
    }
    if (max !== null) {
      if (rc == null) return false;
      if (rc > max) return false;
    }
    return true;
  });
}

function sortItems(
  items: TableHit[],
  query: string,
  field: SortField,
  dir: "asc" | "desc",
  details: Record<string, TableDetails>,
  favoriteIds?: ReadonlySet<string>,
) {
  const mul = dir === "asc" ? 1 : -1;
  const q = query.trim();

  const scored = items.map((it) => ({
    it,
    score: scoreItem(it, q, details[it.object_id ?? it.qualified_name]),
  }));

  scored.sort((a, b) => {
    if (field === "favorites" && favoriteIds) {
      const aSaved = Boolean(a.it.object_id && favoriteIds.has(a.it.object_id));
      const bSaved = Boolean(b.it.object_id && favoriteIds.has(b.it.object_id));
      if (aSaved !== bSaved) return mul * (Number(aSaved) - Number(bSaved));
    }
    if (field === "relevance" || field === "favorites") {
      if (b.score !== a.score) return b.score - a.score;
      // fall through to name tie-break
    } else if (field === "name") {
      return mul * a.it.name.localeCompare(b.it.name, "ru-RU");
    } else if (field === "row_count") {
      const ar = a.it.row_count ?? -1;
      const br = b.it.row_count ?? -1;
      if (ar !== br) return mul * (ar - br);
    } else if (field === "profiled_at") {
      const am = toMillis(a.it.profiled_at) ?? 0;
      const bm = toMillis(b.it.profiled_at) ?? 0;
      if (am !== bm) return mul * (am - bm);
    }

    return a.it.name.localeCompare(b.it.name, "ru-RU");
  });

  return scored.map((s) => s.it);
}

function countTerms(values: Array<string | boolean>) {
  const m = new Map<string, { value: string | boolean; count: number }>();
  for (const v of values) {
    const key = typeof v === "string" ? `s:${v}` : `b:${v}`;
    const cur = m.get(key);
    if (cur) cur.count += 1;
    else m.set(key, { value: v, count: 1 });
  }
  return Array.from(m.values());
}

function makeRowCountFacet(all: TableHit[], selectedMin: number | null, selectedMax: number | null): RowCountFacet {
  const rcs = all.map((t) => t.row_count).filter((x): x is number => x != null);
  const min = rcs.length ? Math.min(...rcs) : 0;
  const max = rcs.length ? Math.max(...rcs) : 0;
  const buckets = [
    { from: 0, to: 9999, label: "до 10 тыс." },
    { from: 10000, to: 99999, label: "10–100 тыс." },
    { from: 100000, to: 999999, label: "100 тыс.–1 млн" },
    { from: 1000000, to: 9999999, label: "1–10 млн" },
    { from: 10000000, to: 49999999, label: "10–50 млн" },
    { from: 50000000, to: 99999999, label: "50–100 млн" },
    { from: 100000000, to: null, label: "более 100 млн" },
  ].map((b) => ({
    ...b,
    count: all.filter((t) => {
      const rc = t.row_count;
      if (rc == null) return false;
      if (rc < b.from) return false;
      if (b.to !== null && rc > b.to) return false;
      return true;
    }).length,
  }));

  return {
    type: "range",
    missing_count: all.length - rcs.length,
    label: "Количество новых строк",
    min,
    max,
    selected_min: selectedMin,
    selected_max: selectedMax,
    buckets,
  };
}

export function snapshotSummary(extraItems: TableHit[] = []): CatalogSummary {
  const snap = loadSnapshot();
  if (!extraItems.length) return snap.summary;
  return {
    ...snap.summary,
    tables: {
      ...snap.summary.tables,
      total: snap.summary.tables.total + extraItems.length,
      with_pii: snap.summary.tables.with_pii + extraItems.filter((item) => item.contains_pii).length,
    },
    columns: {
      ...snap.summary.columns,
      total: snap.summary.columns.total + extraItems.reduce((sum, item) => sum + (item.column_count ?? 0), 0),
    },
    domains: new Set([
      ...snap.hits.map((item) => item.domain).filter(Boolean),
      ...extraItems.map((item) => item.domain).filter(Boolean),
    ]).size,
  };
}

export function snapshotTable(database: string, schema: string, table: string): TableDetails {
  const snap = loadSnapshot();
  const key = `${database}.${schema}.${table}`;
  const d = snap.tables[key];
  if (!d) throw new Error("not_found");
  return d;
}

export function snapshotSearch(
  req: SearchRequest,
  extraItems: TableHit[] = [],
  extraDetails: Record<string, TableDetails> = {},
  favoriteIds?: ReadonlySet<string>,
): SearchResponse {
  const snap = loadSnapshot();
  const offset = Math.max(0, req.page.offset ?? 0);
  const limit = 24;

  const allItems = [...extraItems, ...snap.hits];
  const allDetails = { ...snap.tables, ...extraDetails };
  const filtered = applyFilters(allItems, req, allDetails);
  const sorted = sortItems(filtered, req.query, req.sort.field, req.sort.direction, allDetails, favoriteIds);
  const pageItems = sorted.slice(offset, offset + limit);

  // Facets are computed from the FULL filtered set (like typical faceted search).
  const f = req.filters;
  const selectedRowMin = clampNonNegative(f.row_count.min);
  const selectedRowMax = clampNonNegative(f.row_count.max);

  function termFacet(key: TermKey, label: string) {
    const values: Array<string | boolean> = [];
    let missingCount = 0;
    for (const item of filtered) {
      const data = facetData(key, item, allDetails[item.object_id ?? item.qualified_name]);
      if (data.missing) missingCount++;
      for (const value of data.values) values.push(value);
    }
    const counts = countTerms(values);
    if (key === "contains_pii") {
      return makeTermsFacet(label, [false, true].map(value => ({
        value, label: value ? "Содержит PII" : "Без PII",
        count: counts.find(v => v.value === value)?.count ?? 0,
      })), f[key].map(v => String(v) === "true"), missingCount);
    }
    if (f.missing?.includes(key)) {
      const available = new Set(counts.map(entry => entry.value));
      for (const item of allItems) {
        for (const value of facetData(key, item, allDetails[item.object_id ?? item.qualified_name]).values) {
          if (available.has(value)) continue;
          available.add(value);
          counts.push({ value, count: 0 });
        }
      }
    }
    return makeTermsFacet(label, counts, f[key] ?? [], missingCount);
  }

  const row_count = makeRowCountFacet(filtered, selectedRowMin, selectedRowMax);

  return {
    items: pageItems,
    total: sorted.length,
    page: {
      limit,
      offset,
    },
    facets: {
      domains: termFacet("domains", "Domain"),
      owners: termFacet("owners", "Owner"),
      contains_pii: termFacet("contains_pii", "Перс.данные"),
      entities: termFacet("entities", "Бизнес сущности"),
      processes: termFacet("processes", "Бизнес-процессы"),
      key_indicators: termFacet("key_indicators", "Ключевые показатели"),
      data_types: termFacet("data_types", "Тип данных"),
      stewards: termFacet("stewards", "Стьюард данных"),
      layers: termFacet("layers", "Слой"),
      environments: termFacet("environments", "Среда"),
      departments: termFacet("departments", "Технологический стек"),
      statuses: termFacet("statuses", "Статусы витрин"),
      raw_statuses: termFacet("raw_statuses", "Статусы сырых данных"),
      source_systems: termFacet("source_systems", "Системы-источники"),
      criticalities: termFacet("criticalities", "Критичность"),
      consumers: termFacet("consumers", "Consumers"),
      row_count,
    },
  };
}

export function snapshotSelection(
  req: SearchRequest,
  extraItems: TableHit[] = [],
  extraDetails: Record<string, TableDetails> = {},
  favoriteIds?: ReadonlySet<string>,
): CatalogSelectionItem[] {
  const snap = loadSnapshot();
  const allItems = [...extraItems, ...snap.hits];
  const allDetails = { ...snap.tables, ...extraDetails };
  const filtered = applyFilters(allItems, req, allDetails);
  const sorted = sortItems(filtered, req.query, req.sort.field, req.sort.direction, allDetails, favoriteIds);

  return sorted.map((item) => ({
    item,
    details: allDetails[item.object_id ?? item.qualified_name] ?? null,
  }));
}
