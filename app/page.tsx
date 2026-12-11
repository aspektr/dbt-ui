import type { CatalogSummary, SearchRequest, SearchResponse } from "@/lib/catalog/types";
import { CatalogPage } from "@/components/catalog/catalog-page";
import { snapshotSearch, snapshotSummary } from "@/lib/catalog/snapshot";

export const dynamic = "force-dynamic";

const INITIAL_BODY: SearchRequest = {
  query: "",
  filters: {
    databases: [],
    schemas: [],
    domains: [],
    owners: [],
    contains_pii: [],
    entities: [],
    processes: [],
    key_indicators: [],
    data_types: [],
    stewards: [],
    layers: [],
    environments: [],
    departments: [],
    statuses: [],
    raw_statuses: [],
    source_systems: [],
    criticalities: [],
    consumers: [],
    row_count: { min: null, max: null },
  },
  sort: {
    field: "relevance",
    direction: "desc",
  },
  page: {
    limit: 24,
    offset: 0,
  },
  include_facets: true,
};

export default async function Page() {
  let initialSummary: CatalogSummary | null = null;
  let initialSearch: SearchResponse | null = null;

  try {
    initialSummary = snapshotSummary();
  } catch {
    initialSummary = null;
  }

  try {
    initialSearch = snapshotSearch(INITIAL_BODY);
  } catch {
    initialSearch = null;
  }

  return <CatalogPage initialSummary={initialSummary} initialSearch={initialSearch} />;
}
