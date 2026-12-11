import { account } from "@/lib/auth/session";
import { favoriteList } from "@/lib/catalog/favorites";
import type { SearchRequest } from "@/lib/catalog/types";
import { snapshotSearch, snapshotSelection } from "@/lib/catalog/snapshot";
import { listCatalogObjects } from "@/lib/catalog/repository";
import { recordToDetails, recordToHit } from "@/lib/catalog/manual";

function clampNonNegative(value: number | null) {
  if (value === null || !Number.isFinite(value)) return null;
  return Math.max(0, value);
}

export function sanitizeSearchRequest(body: SearchRequest): SearchRequest {
  return {
    ...body,
    include_facets: true,
    page: {
      limit: 24,
      offset: Math.max(0, body.page.offset ?? 0),
    },
    filters: {
      ...body.filters,
      row_count: {
        min: clampNonNegative(body.filters.row_count.min),
        max: clampNonNegative(body.filters.row_count.max),
      },
    },
  };
}

async function catalogSources(request: SearchRequest) {
  const user = request.sort.field === "favorites" ? await account() : null;
  const favoriteIds = user ? new Set((await favoriteList(user)).map(item => item.id)) : undefined;
  const records = await listCatalogObjects();
  const hits = records.map(recordToHit);
  const details = Object.fromEntries(
    records.map((record) => {
      const detail = recordToDetails(record);
      return [record.id, detail];
    }),
  );
  return { hits, details, favoriteIds };
}

export async function searchAllCatalog(request: SearchRequest) {
  const { hits, details, favoriteIds } = await catalogSources(request);
  return snapshotSearch(sanitizeSearchRequest(request), hits, details, favoriteIds);
}

export async function selectAllCatalog(request: SearchRequest) {
  const { hits, details, favoriteIds } = await catalogSources(request);
  return snapshotSelection(sanitizeSearchRequest(request), hits, details, favoriteIds);
}
