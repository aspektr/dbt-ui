"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useReviewRefresh } from "@/hooks/use-review-refresh";
import { REVIEW_ROLES } from "@/lib/catalog/editor-types";
import { REVIEW_SORTS, reviewPath, reviewQuery, reviewSort } from "@/lib/catalog/review-view";
import type { Review } from "@/lib/catalog/reviews";

const collator = new Intl.Collator("ru", { numeric: true });
const dateFormat = new Intl.DateTimeFormat("ru", { dateStyle: "short", timeStyle: "short", timeZone: "UTC" });

function statusKey(item: Review) {
  return item.status_id === null ? "none" : "id-" + item.status_id;
}

export function ReviewList({ initial }: { initial: Review[] }) {
  const router = useRouter();
  const params = useSearchParams();
  useReviewRefresh(router.refresh);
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
    if (wanted !== tab) router.replace(reviewPath({ tab, sort }), { scroll: false });
  }, [router, wanted, tab, sort]);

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
    <h1 className="text-2xl font-semibold">Объекты на ревью · {initial.length}</h1>
    <Tabs value={tab} onValueChange={value => router.replace(reviewPath({ tab: value, sort }), { scroll: false })}>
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
            onChange={event => router.replace(reviewPath({ tab, sort: event.target.value }), { scroll: false })}>
            {Object.entries(REVIEW_SORTS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        {items.length ? <ul className="divide-y rounded-md border">{items.map(item =>
          <li key={item.id}><Link href={`/objects/${encodeURIComponent(item.id)}/edit?review=1${query ? "&" + query : ""}`} className="block p-3 hover:bg-muted">
            <div className="font-medium">{item.name}</div>
            <div>{[item.status ?? "Без статуса", ...item.roles.map(role => REVIEW_ROLES[role])].join(" · ")}</div>
            <div className="text-muted-foreground">{item.status_entered_at
              ? <time dateTime={item.status_entered_at}>В статусе с {dateFormat.format(new Date(item.status_entered_at))} UTC</time>
              : "Дата неизвестна"}</div>
          </Link></li>)}</ul> : <p>У вас нет объектов на ревью.</p>}
      </TabsContent>
    </Tabs>
  </section>;
}
