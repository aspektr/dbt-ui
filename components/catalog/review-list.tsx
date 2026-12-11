"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useReviewRefresh } from "@/hooks/use-review-refresh";
import { REVIEW_ROLES } from "@/lib/catalog/editor-types";
import { REVIEW_SORTS, reviewPath, reviewQuery, reviewSort } from "@/lib/catalog/review-view";
import type { Review } from "@/lib/catalog/reviews";

import { FavoriteButton, useFavorites } from "./favorites";
import { TableDetailsSheet } from "./table-details-sheet";
import type { Favorite } from "@/lib/catalog/favorites";

const collator = new Intl.Collator("ru", { numeric: true });
const dateFormat = new Intl.DateTimeFormat("ru", { dateStyle: "short", timeStyle: "short", timeZone: "UTC" });

function statusKey(item: Favorite) {
  return item.status_id === null ? "none" : "id-" + item.status_id;
}

export function ReviewList({ initial }: { initial: Review[] }) {
  const router = useRouter();
  useReviewRefresh(router.refresh);
  return <ObjectList initial={initial} favorites={false} />;
}

export function FavoritesList() {
  const state = useFavorites();
  if (!state?.items) return <p>Загрузка избранного…</p>;
  return <ObjectList initial={state.items} favorites />;
}

function ObjectList({ initial, favorites }: { initial: (Favorite | Review)[]; favorites: boolean }) {
  const router = useRouter();
  const params = useSearchParams();
  const path = favorites ? "/profile/favorites" : "/profile/reviews";
  const [selected, setSelected] = useState<Favorite | null>(null);
  const table = useMemo(() => selected && ({
    objectId: selected.id, name: selected.name, source: "manual" as const, database: "manual", schema: "catalog",
  }), [selected]);
  const groups = new Map<string, { label: string; category: Review["category"]; count: number }>();
  for (const item of initial) {
    const key = statusKey(item);
    const group = groups.get(key);
    if (group) group.count++;
    else groups.set(key, { label: item.status ?? "Без статуса", category: item.category, count: 1 });
  }
  const labels = new Set<string>();
  const duplicates = new Set<string>();
  for (const { label } of groups.values()) {
    if (labels.has(label)) duplicates.add(label);
    labels.add(label);
  }
  const wanted = params.get("tab") || "all";
  const tab = groups.has(wanted) ? wanted : "all";
  const sort = reviewSort(params.get("sort") ?? undefined);
  useEffect(() => {
    if (wanted !== tab) router.replace(reviewPath({ tab, sort }, path), { scroll: false });
  }, [router, wanted, tab, sort, path]);

  const items = initial.filter(item => tab === "all" || statusKey(item) === tab);
  items.sort((a, b) => {
    const byName = collator.compare(a.name, b.name);
    if (sort === "ascending" || sort === "descending") {
      return (sort === "ascending" ? byName : -byName) || a.id.localeCompare(b.id);
    }
    const left = a.status_entered_at, right = b.status_entered_at;
    if (!!left !== !!right) return left ? -1 : 1;
    const byDate = left && right ? left.localeCompare(right) : 0;
    return (sort === "oldest" ? byDate : -byDate) || byName || a.id.localeCompare(b.id);
  });
  const query = reviewQuery(tab, sort);
  return <section className="mx-auto max-w-4xl space-y-4">
    <h1 className="text-2xl font-semibold">{favorites ? "Избранное" : "Объекты на ревью"} · {initial.length}</h1>
    <Tabs value={tab} onValueChange={value => router.replace(reviewPath({ tab: value, sort }, path), { scroll: false })}>
      <div className="overflow-x-auto">
        <TabsList aria-label="Статусы объектов">
          <TabsTrigger value="all">Все · {initial.length}</TabsTrigger>
          {Array.from(groups).sort((a, b) => collator.compare(a[1].label, b[1].label)).map(([key, group]) =>
            <TabsTrigger key={key} value={key}>{group.label}
              {duplicates.has(group.label) && group.category && (group.category === "raw_status" ? " (RAW)" : " (витрины)")} · {group.count}
            </TabsTrigger>)}
        </TabsList>
      </div>
      <TabsContent value={tab} className="space-y-3">
        <label className="flex flex-wrap items-center gap-2">Сортировка
          <select className="rounded border bg-background p-2" value={sort}
            onChange={event => router.replace(reviewPath({ tab, sort: event.target.value }, path), { scroll: false })}>
            {Object.entries(REVIEW_SORTS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        {items.length ? <ul className="divide-y rounded-md border">{items.map(item => {
          const content = <>
            <span className="block font-medium">{item.name}</span>
            <span className="block">{[item.status ?? "Без статуса", ...("roles" in item ? item.roles.map(role => REVIEW_ROLES[role]) : [])].join(" · ")}</span>
            <span className="block text-muted-foreground">{item.status_entered_at
              ? <time dateTime={item.status_entered_at}>В статусе с {dateFormat.format(new Date(item.status_entered_at))} UTC</time>
              : "Дата неизвестна"}</span>
          </>;
          return <li key={item.id} className="flex items-center">
            {favorites ? <>
              <button type="button" className="flex-1 p-3 text-left hover:bg-muted" onClick={() => setSelected(item)}>{content}</button>
              <FavoriteButton id={item.id} name={item.name} />
            </> : <Link className="block flex-1 p-3 hover:bg-muted"
              href={`/objects/${encodeURIComponent(item.id)}/edit?review=1${query ? "&" + query : ""}`}>{content}</Link>}
          </li>;
        })}</ul> : <p>{favorites ? "У вас пока нет избранных объектов." : "У вас нет объектов на ревью."}</p>}
      </TabsContent>
    </Tabs>
    {favorites && <TableDetailsSheet open={!!table} table={table} onOpenChange={open => { if (!open) setSelected(null); }} />}
  </section>;
}
