"use client";

import { useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import type { SearchFacets, SearchRequest, TermsFacetValue } from "@/lib/catalog/types";

type FacetKey = Exclude<keyof SearchFacets, "row_count">;

const FACET_CONFIG: Array<{ key: FacetKey; title: string; filterKey: keyof SearchRequest["filters"] }> = [
  { key: "domains", title: "Домен", filterKey: "domains" },
  { key: "owners", title: "Владелец", filterKey: "owners" },
  { key: "stewards", title: "Стьюард данных", filterKey: "stewards" },
  { key: "layers", title: "Слой", filterKey: "layers" },
  { key: "environments", title: "Среда", filterKey: "environments" },
  { key: "departments", title: "Технологический стек", filterKey: "departments" },
  { key: "statuses", title: "Статусы витрин", filterKey: "statuses" },
  { key: "raw_statuses", title: "Статусы сырых данных", filterKey: "raw_statuses" },
  { key: "source_systems", title: "Системы-источники", filterKey: "source_systems" },
  { key: "consumers", title: "Потребители", filterKey: "consumers" },
  { key: "contains_pii", title: "Перс.данные", filterKey: "contains_pii" },
  { key: "entities", title: "Бизнес сущности", filterKey: "entities" },
  { key: "processes", title: "Бизнес-процессы", filterKey: "processes" },
  { key: "key_indicators", title: "Ключевые показатели", filterKey: "key_indicators" },
  { key: "data_types", title: "Типы данных", filterKey: "data_types" },
];

function toggleValue<T>(list: T[], value: T) {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

function FacetValues({
  values,
  selected,
  onChange,
}: {
  values: TermsFacetValue[];
  selected: string[];
  onChange: (next: string[]) => void;
}) {
  const ordered = useMemo(() => {
    // Only use API-provided values; keep selected ones at the top.
    const copy = [...values];
    copy.sort((a, b) => {
      const as = selected.includes(a.value) ? 0 : 1;
      const bs = selected.includes(b.value) ? 0 : 1;
      if (as !== bs) return as - bs;
      return b.count - a.count;
    });
    return copy;
  }, [values, selected]);

  return (
    <div className="space-y-2">
      {ordered.map((v) => (
        <label
          key={v.value}
          className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-2 text-sm leading-tight"
        >
          <Checkbox
            checked={selected.includes(v.value)}
            onCheckedChange={() => onChange(toggleValue(selected, v.value))}
            className="mt-0.5"
          />
          <span className="truncate" title={v.label}>{v.label}</span>
          <div className="tabular-nums text-muted-foreground">
            {v.count}
          </div>
        </label>
      ))}
    </div>
  );
}

function MissingRow({ count, checked, onChange }: { count: number; checked: boolean; onChange: () => void }) {
  return (
    <label className="mt-2 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 text-sm">
      <Checkbox checked={checked} onCheckedChange={onChange} />
      <span>Не заполнено</span>
      <span className="tabular-nums text-muted-foreground">{count}</span>
    </label>
  );
}

export function FacetPanel({
  facets,
  filters,
  onFiltersChange,
  onReset,
}: {
  facets: SearchFacets | null;
  filters: SearchRequest["filters"];
  onFiltersChange: (next: SearchRequest["filters"]) => void;
  onReset: () => void;
}) {
  function toggleMissing(key: keyof SearchFacets) {
    onFiltersChange({
      ...filters,
      missing: toggleValue(filters.missing ?? [], key),
      row_count: key === "row_count" ? { min: null, max: null } : filters.row_count,
    });
  }

  const selectedBadges = useMemo(() => {
    const entries: Array<{ key: string; value: string }> = [];
    for (const cfg of FACET_CONFIG) {
      const sel = filters[cfg.filterKey] as string[];
      for (const v of sel) entries.push({ key: cfg.title, value: v });
    }
    for (const key of filters.missing ?? []) {
      const title = key === "row_count" ? "Количество новых строк" : FACET_CONFIG.find(cfg => cfg.key === key)?.title;
      if (title) entries.push({ key: title, value: "Не заполнено" });
    }
    return entries;
  }, [filters]);

  return (
    <Card className="shadow-none">
      <CardHeader className="py-3">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-sm">Фильтры</CardTitle>
          <Button variant="outline" size="sm" onClick={onReset}>
            Сбросить
          </Button>
        </div>
      </CardHeader>
      <CardContent className="p-3 pt-0">
        {selectedBadges.length > 0 && (
          <div className="mb-3 flex flex-wrap gap-1">
            {selectedBadges.map((b, i) => (
              <Badge key={`${b.key}:${b.value}:${i}`} variant="secondary">
                {b.key}: {b.value}
              </Badge>
            ))}
          </div>
        )}

        <Accordion type="multiple" defaultValue={[]}>
          <AccordionItem value="row_count">
            <AccordionTrigger className="text-sm" title="Количество диапазонов в списке">
              <span className="flex items-center gap-2">
                Количество новых строк
                <Badge
                  variant="secondary"
                  className="h-5 min-w-5 justify-center rounded-full px-1 text-[11px] tabular-nums"
                >
                  {facets?.row_count?.buckets?.length ?? 0}
                </Badge>
              </span>
            </AccordionTrigger>
            <AccordionContent>
              {facets?.row_count?.buckets?.length ? (
                <div className="grid grid-cols-1 gap-1">
                  {facets.row_count.buckets.map((b) => (
                    <button
                      key={b.label}
                      type="button"
                      className="flex items-center justify-between rounded-md border border-border bg-card px-2 py-1 text-sm hover:bg-accent"
                      onClick={() => onFiltersChange({
                        ...filters,
                        missing: filters.missing?.filter(key => key !== "row_count"),
                        row_count: { min: b.from, max: b.to },
                      })}
                    >
                      <span className="truncate">{b.label}</span>
                      <span className="tabular-nums text-muted-foreground">
                        {b.count}
                      </span>
                    </button>
                  ))}
                  <MissingRow count={facets.row_count.missing_count} checked={!!filters.missing?.includes("row_count")} onChange={() => toggleMissing("row_count")} />
                </div>
              ) : null}
            </AccordionContent>
          </AccordionItem>

          {FACET_CONFIG.map((cfg) => {
            const facet = facets?.[cfg.key];
            const selected = filters[cfg.filterKey] as string[];
            const values = facet?.values ?? [];
            const countHint = selected.length > 0
              ? `Доступно значений: ${values.length}. Выбрано значений: ${selected.length} (в скобках).`
              : `Доступно значений: ${values.length}.`;

            return (
              <AccordionItem key={cfg.key} value={cfg.key}>
                <AccordionTrigger className="text-sm" title={countHint} aria-label={`${cfg.title}. ${countHint}`}>
                  <span className="flex items-center gap-2">
                    {cfg.title}
                    <Badge
                      variant="secondary"
                      className="h-5 min-w-5 justify-center rounded-full px-1 text-[11px] tabular-nums"
                    >
                      {values.length}
                    </Badge>
                  </span>
                  {selected.length > 0 ? (
                    <span className="ml-2 text-xs text-muted-foreground">
                      ({selected.length})
                    </span>
                  ) : null}
                </AccordionTrigger>
                <AccordionContent>
                  <div className="h-[220px] overflow-y-auto pr-2">
                    <FacetValues
                      values={values}
                      selected={selected}
                      onChange={(next) =>
                        onFiltersChange({
                          ...filters,
                          [cfg.filterKey]: next,
                        })
                      }
                    />
                    {facet && <MissingRow count={facet.missing_count} checked={!!filters.missing?.includes(cfg.key)} onChange={() => toggleMissing(cfg.key)} />}
                  </div>
                </AccordionContent>
              </AccordionItem>
            );
          })}
        </Accordion>
      </CardContent>
    </Card>
  );
}
