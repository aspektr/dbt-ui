"use client";

import { useEffect, useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Inbox, Search as SearchIcon, SlidersHorizontal } from "lucide-react";
import type {
  CatalogSummary,
  SearchRequest,
  SearchResponse,
  SortDirection,
  SortField,
  TableHit,
} from "@/lib/catalog/types";
import { getSummary, searchCatalog } from "@/lib/catalog/client";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { SummaryCards } from "@/components/catalog/summary-cards";
import { FacetPanel } from "@/components/catalog/facet-panel";
import { TableCard } from "@/components/catalog/table-card";
import { TableDetailsSheet } from "@/components/catalog/table-details-sheet";
import { useFavorites } from "./favorites";
import { useProfile } from "./profile";
import Link from "next/link";
import { AppHeader } from "@/components/catalog/app-header";
import { CatalogExportButton } from "@/components/catalog/catalog-export-button";

const LIMIT = 24;

const EMPTY_FILTERS: SearchRequest["filters"] = {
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
};

function pageFromOffset(offset: number) {
  return Math.floor(offset / LIMIT) + 1;
}

export function CatalogPage({
  initialSummary,
  initialSearch,
}: {
  initialSummary: CatalogSummary | null;
  initialSearch: SearchResponse | null;
}) {
  const { user, basePath } = useProfile();
  const selectionKey = basePath + "/catalog/export-selection";
  const [summary, setSummary] = useState<CatalogSummary | null>(initialSummary);
  const [summaryLoading, setSummaryLoading] = useState(!initialSummary);
  const [summaryError, setSummaryError] = useState<string | null>(null);

  const [query, setQuery] = useState("");
  const debouncedQuery = useDebouncedValue(query, 400);

  const [filters, setFilters] = useState<SearchRequest["filters"]>(
    initialSearch ? { ...EMPTY_FILTERS, row_count: { min: null, max: null } } : EMPTY_FILTERS,
  );
  const [sortField, setSortField] = useState<SortField>("relevance");
  const favorites = useFavorites();
  const rankedFavorites = sortField === "favorites" ? favorites?.ids : undefined;
  const [sortDir, setSortDir] = useState<SortDirection>("desc");

  const [offset, setOffset] = useState(0);

  useEffect(() => {
    const saved = sessionStorage.getItem(selectionKey);
    if (!saved) return;
    sessionStorage.removeItem(selectionKey);
    try {
      const selection: SearchRequest = JSON.parse(saved);
      setQuery(selection.query);
      setFilters({ ...EMPTY_FILTERS, ...selection.filters });
      setSortField(selection.sort.field);
      setSortDir(selection.sort.direction);
      setOffset(selection.page.offset);
    } catch {
      // An obsolete selection can be discarded when the catalogue changes.
    }
  }, [selectionKey]);

  const [searchRes, setSearchRes] = useState<SearchResponse | null>(initialSearch);
  const [searchLoading, setSearchLoading] = useState(!initialSearch);
  const [searchError, setSearchError] = useState<string | null>(null);

  const [detailsOpen, setDetailsOpen] = useState(false);
  const [selectedTable, setSelectedTable] = useState<
    { objectId?: string; database: string; schema: string; name: string; source?: "snapshot" | "manual" } | null
  >(null);

  const facets = searchRes?.facets ?? null;

  // Load summary.
  useEffect(() => {
    const ac = new AbortController();
    setSummaryLoading(!summary);
    setSummaryError(null);
    getSummary(ac.signal)
      .then((s) => setSummary(s))
      .catch((e) => {
        if (ac.signal.aborted) return;
        setSummaryError(e instanceof Error ? e.message : "Ошибка загрузки");
      })
      .finally(() => {
        if (ac.signal.aborted) return;
        setSummaryLoading(false);
      });
    return () => ac.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const requestBody: SearchRequest = useMemo(() => {
    return {
      query: debouncedQuery,
      filters,
      sort: {
        field: sortField,
        direction: sortDir,
      },
      page: {
        limit: LIMIT,
        offset,
      },
      include_facets: true,
    };
  }, [debouncedQuery, filters, sortField, sortDir, offset]);

  // Search whenever inputs change.
  useEffect(() => {
    const ac = new AbortController();
    setSearchLoading(true);
    setSearchError(null);
    searchCatalog(requestBody, ac.signal)
      .then((r) => setSearchRes(r))
      .catch((e) => {
        if (ac.signal.aborted) return;
        setSearchError(e instanceof Error ? e.message : "Ошибка поиска");
        // Keep the last good page instead of flashing to empty.
      })
      .finally(() => {
        if (ac.signal.aborted) return;
        setSearchLoading(false);
      });
    return () => ac.abort();
  }, [requestBody, rankedFavorites]);

  const total = searchRes?.total ?? 0;
  const currentPage = pageFromOffset(offset);
  const totalPages = Math.max(1, Math.ceil(total / LIMIT));
  const inputsAreDebouncing = query !== debouncedQuery;

  function openDetails(item: TableHit) {
    setSelectedTable({ objectId: item.object_id ?? undefined, database: item.database, schema: item.schema, name: item.name, source: item.source });
    setDetailsOpen(true);
  }

  const results: TableHit[] = searchRes?.items ?? [];

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-7xl p-4 md:p-6 space-y-4">
        <AppHeader />
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-semibold">Ваши данные</h1>
              <div className="mt-1 text-sm text-muted-foreground">
                {searchLoading ? (
                  <span>Загрузка…</span>
                ) : (
                  <span>
                    Найдено таблиц: <span className="font-medium">{total}</span>
                  </span>
                )}
              </div>
            </div>
            <Badge variant="outline" className="hidden md:inline-flex">limit {LIMIT}</Badge>
          </div>

          <div className="flex flex-col md:flex-row gap-2 md:items-center">
            <div className="relative flex-1">
              <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setOffset(0);
                }}
                placeholder="Полнотекстовый поиск"
                className="pl-9"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <Select
                value={sortField}
                onValueChange={(v) => {
                  setSortField(v as SortField);
                  setOffset(0);
                }}
              >
                <SelectTrigger aria-label="Критерий сортировки" className="w-[195px]">
                  <SelectValue placeholder="Сортировка" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="relevance">Релевантность</SelectItem>
                  <SelectItem value="name">Наименование</SelectItem>
                  <SelectItem value="row_count">Объем</SelectItem>
                  <SelectItem value="profiled_at">Последнее обновление</SelectItem>
                  <SelectItem value="favorites">Избранное</SelectItem>
                </SelectContent>
              </Select>
              <Select
                value={sortDir}
                onValueChange={(v) => {
                  setSortDir(v as SortDirection);
                  setOffset(0);
                }}
              >
                <SelectTrigger aria-label="Направление сортировки">
                  <SelectValue placeholder="Напр." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="asc">По возрастанию</SelectItem>
                  <SelectItem value="desc">По убыванию</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {summaryError ? (
            <Card className="shadow-none">
              <CardContent className="p-3 flex items-center justify-between gap-3">
                <div className="text-sm">
                  <div className="font-medium">Не удалось загрузить сводку</div>
                  <div className="text-muted-foreground break-words">
                    {summaryError}
                  </div>
                </div>
                <Button
                  variant="outline"
                  onClick={() => {
                    setSummary(null);
                    setSummaryLoading(true);
                    setSummaryError(null);
                    // re-run effect by directly calling
                    const ac = new AbortController();
                    getSummary(ac.signal)
                      .then((s) => setSummary(s))
                      .catch((e) => setSummaryError(e instanceof Error ? e.message : "Ошибка"))
                      .finally(() => setSummaryLoading(false));
                  }}
                >
                  Повторить
                </Button>
              </CardContent>
            </Card>
          ) : (
            <SummaryCards summary={summary} isLoading={summaryLoading} />
          )}
        </div>

        <Separator />

        <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-4">
          <div className="lg:sticky lg:top-4 self-start">
            <div className="flex items-center gap-2 mb-2 text-sm text-muted-foreground lg:hidden">
              <SlidersHorizontal className="h-4 w-4" />
              Фильтры
            </div>
              <FacetPanel
                facets={facets}
                filters={filters}
                onFiltersChange={(next) => {
                setFilters(next);
                setOffset(0);
              }}
              onReset={() => {
                setFilters(EMPTY_FILTERS);
                setOffset(0);
              }}
            />
          </div>

          <div className="space-y-3">
            {searchError ? (
              <Card className="shadow-none">
                <CardContent className="p-4">
                  <div className="font-medium">Ошибка поиска</div>
                  <div className="mt-1 text-sm text-muted-foreground break-words">
                    {searchError}
                  </div>
                  <Button
                    className="mt-3"
                    variant="outline"
                    onClick={() => {
                      // re-trigger by nudging offset.
                      setOffset((o) => o);
                    }}
                  >
                    Повторить
                  </Button>
                </CardContent>
              </Card>
            ) : null}

            <div className="flex items-center justify-between gap-2">
              <div className="text-sm text-muted-foreground">
                Страница {currentPage} из {totalPages}
              </div>
              <div className="flex flex-wrap justify-end gap-2">
                {user ? <CatalogExportButton
                  request={requestBody}
                  disabled={inputsAreDebouncing || searchLoading || searchError !== null || total === 0}
                /> : <Button asChild variant="outline" size="sm">
                  <Link href="/login" onClick={() => sessionStorage.setItem(selectionKey, JSON.stringify({ ...requestBody, query }))}>
                    Войти, чтобы скачать Excel
                  </Link>
                </Button>}
                <Button
                  variant="outline"
                  size="sm"
                  disabled={offset <= 0 || searchLoading}
                  onClick={() => setOffset((o) => Math.max(0, o - LIMIT))}
                >
                  Назад
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={offset + LIMIT >= total || searchLoading}
                  onClick={() => setOffset((o) => o + LIMIT)}
                >
                  Вперёд
                </Button>
              </div>
            </div>

            {searchLoading && !searchRes ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                {Array.from({ length: 6 }).map((_, i) => (
                  <Card key={i} className="shadow-none">
                    <CardContent className="p-4">
                      <Skeleton className="h-4 w-2/3" />
                      <Skeleton className="mt-2 h-12 w-full" />
                      <Skeleton className="mt-3 h-4 w-1/2" />
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : results.length === 0 ? (
              <Empty>
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <Inbox />
                  </EmptyMedia>
                  <EmptyTitle>Ничего не найдено</EmptyTitle>
                  <EmptyDescription>
                    Попробуйте изменить запрос или снять часть фильтров.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                {results.map((it) => (
                  <TableCard key={it.id} item={it} onOpen={() => openDetails(it)} />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <TableDetailsSheet
        open={detailsOpen}
        onOpenChange={setDetailsOpen}
        table={selectedTable}
      />
    </div>
  );
}
