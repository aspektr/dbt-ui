"use client";

import { ObjectAuditText } from "./object-audit-text";

import { useEffect, useMemo, useState } from "react";
import { useProfile } from "./profile";
import Link from "next/link";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import type { TableDetails } from "@/lib/catalog/types";
import { getTableDetails } from "@/lib/catalog/client";
import { YamlPreviewDialog } from "@/components/catalog/yaml-preview-dialog";

function formatDate(iso: string | null) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  // Use a fixed timezone to avoid SSR/CSR hydration mismatches.
  return new Intl.DateTimeFormat("ru-RU", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
    timeZone: "UTC",
  }).format(d);
}

export function TableDetailsSheet({
  open,
  onOpenChange,
  table,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  table: { database: string; schema: string; name: string; source?: "snapshot" | "manual" } | null;
}) {
  const { user } = useProfile();
  const [details, setDetails] = useState<TableDetails | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const key = useMemo(() => {
    if (!table) return null;
    return `${table.database}.${table.schema}.${table.name}`;
  }, [table]);

  useEffect(() => {
    if (!open || !table) return;
    const ac = new AbortController();
    setIsLoading(true);
    setError(null);
    setDetails(null);

    getTableDetails(table.database, table.schema, table.name, ac.signal)
      .then((d) => setDetails(d))
      .catch((e) => {
        if (ac.signal.aborted) return;
        setError(e instanceof Error ? e.message : "Ошибка загрузки");
      })
      .finally(() => {
        if (ac.signal.aborted) return;
        setIsLoading(false);
      });

    return () => ac.abort();
  }, [open, key, table]);

  const pii = details?.pii;
  const piiWarn = !!pii && (pii.contains_pii || pii.classification !== "none");

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-xl p-0">
        <div className="p-4">
          <SheetHeader>
            <SheetTitle className="text-base">
              {table
                ? table.source === "manual"
                  ? table.name
                  : `${table.database}.${table.schema}.${table.name}`
                : "Таблица"}
            </SheetTitle>
          </SheetHeader>
        </div>
        <Separator />
        <ScrollArea className="h-[calc(100vh-120px)]">
          <div className="p-4 space-y-4">
            {isLoading ? (
              <div className="space-y-3">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-16 w-full" />
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-48 w-full" />
              </div>
            ) : error ? (
              <div className="rounded-md border border-border bg-card p-4">
                <div className="font-medium">Ошибка загрузки деталей</div>
                <div className="mt-1 text-sm text-muted-foreground break-words">
                  {error}
                </div>
                <Button
                  className="mt-3"
                  variant="outline"
                  onClick={() => {
                    // Trigger reload by closing and reopening.
                    onOpenChange(false);
                    setTimeout(() => onOpenChange(true), 0);
                  }}
                >
                  Повторить
                </Button>
              </div>
            ) : details ? (
              <>
                <div className="space-y-2">
                  {details.audit && <ObjectAuditText audit={details.audit} />}
                  {details.technical_name ? (
                    <div className="text-sm font-mono text-muted-foreground">
                      dbt: {details.technical_name}
                    </div>
                  ) : null}
                  {details.source === "manual" && details.object_id ? (
                    <div className="flex flex-wrap gap-2">
                      {user?.editor && <Button asChild size="sm"><Link href={`/objects/${details.object_id}/edit`}>Редактировать</Link></Button>}
                      <YamlPreviewDialog objectId={details.object_id} technicalName={details.technical_name ?? details.name} />
                    </div>
                  ) : null}
                  <div className="flex flex-wrap gap-1">
                    {details.domain ? (
                      <Badge variant="secondary">Домен: {details.domain}</Badge>
                    ) : null}
                    {details.owner ? (
                      <Badge variant="secondary">{details.source_name ? "Владелец системы" : "Владелец"}: {details.owner}</Badge>
                    ) : null}
                    {details.steward ? <Badge variant="secondary">Стьюард: {details.steward}</Badge> : null}
                    {details.layer ? <Badge variant="secondary">Слой: {details.layer}</Badge> : null}
                    {details.environment ? <Badge variant="secondary">Среда: {details.environment}</Badge> : null}
                    {details.department ? <Badge variant="secondary">Технологический стек: {details.department}</Badge> : null}
                    {details.status ? <Badge variant="outline">Статус: {details.status}</Badge> : null}
                    <Badge variant="secondary">Конфиденциальные данные: {details.contains_confidential_data ? "да" : "нет"}</Badge>
                    {pii ? (
                      <Badge
                        variant={piiWarn ? "outline" : "secondary"}
                        className={
                          piiWarn ? "border-destructive/40 text-destructive" : undefined
                        }
                      >
                        {piiWarn ? `PII: ${pii.classification}` : "PII: нет"}
                      </Badge>
                    ) : null}
                  </div>
                  {details.source !== "manual" ? (
                    <div className="text-sm text-muted-foreground">
                      Database: {details.database} · Schema: {details.schema}
                    </div>
                  ) : null}
                  <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
                    {details.source_name && <>
                      <div>Система-источник</div><div>{details.source_system}</div>
                      <div>Объект в источнике</div><div>{details.source_object ?? "—"}</div>
                      <div>Имя dbt source</div><div>{details.source_name}</div>
                      <div>Физическая схема</div><div>{details.source_schema}</div>
                      <div>Режим загрузки</div><div>{details.load_mode ?? "—"}</div>
                    </>}
                    <div className="text-muted-foreground">Количество новых строк</div>
                    <div className="tabular-nums">{details.row_count_bucket ?? details.row_count ?? "—"}</div>
                    <div className="text-muted-foreground">Период поступления</div>
                    <div>{details.row_count_period ?? "Не выбрано"}</div>
                    <div className="text-muted-foreground">Статус</div>
                    <div>{details.status ?? "—"}</div>
                    <div className="text-muted-foreground">Profiled at</div>
                    <div className="truncate">
                      {formatDate(details.profiled_at) ?? "—"}
                    </div>
                  </div>
                </div>

                <div>
                  <div className="font-medium">Описание</div>
                  <div className="mt-1 text-sm text-muted-foreground whitespace-pre-wrap">
                    {details.description || "Нет описания"}
                  </div>
                </div>

                {(details.entities?.length || details.processes?.length) ? (
                  <div className="grid grid-cols-1 gap-3">
                    {details.entities?.length ? (
                      <div>
                        <div className="font-medium">Entities</div>
                        <div className="mt-1 flex flex-wrap gap-1">
                          {details.entities.map((e) => (
                            <Badge key={e.name} variant="secondary">
                              {e.name}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    ) : null}
                    {details.processes?.length ? (
                      <div>
                        <div className="font-medium">Processes</div>
                        <div className="mt-1 flex flex-wrap gap-1">
                          {details.processes.map((p) => (
                            <Badge key={p.name} variant="secondary">
                              {p.name}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {details.consumers?.length ? (
                  <div><div className="font-medium">Потребители</div><div className="mt-1 flex flex-wrap gap-1">{details.consumers.map((consumer) => <Badge key={`${consumer.type}:${consumer.name}`} variant="secondary">{consumer.name} · {consumer.type}</Badge>)}</div></div>
                ) : null}

                <div>
                  <div className="font-medium">Колонки ({details.columns.length})</div>
                  <div className="mt-2 space-y-2">
                    {details.columns.map((c) => (
                      <div
                        key={c.name}
                        className="rounded-md border border-border bg-card p-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-medium truncate">{c.name}</div>
                            <div className="mt-0.5 text-xs text-muted-foreground">
                              {c.data_type}
                              {c.key_indicator_name && ` · Название ключевого показателя: ${c.key_indicator_name}`}
                              {c.column_type ? ` · ${c.column_type.code} — ${c.column_type.label}` : ""}
                              {c.nullable ? " · nullable" : " · not null"}
                            </div>
                          </div>
                          {c.pii?.contains_pii ? (
                            <Badge
                              variant="outline"
                              className="border-destructive/40 text-destructive"
                            >
                              PII
                            </Badge>
                          ) : null}
                        </div>
                        {c.description ? (
                          <div className="mt-2 text-sm text-muted-foreground">
                            {c.description}
                          </div>
                        ) : null}
                        {c.tests?.length ? <div className="mt-2 flex flex-wrap gap-1">{c.tests.map((test, index) => <Badge key={`${test.code}:${index}`} variant="outline">{test.code}</Badge>)}</div> : null}
                        {c.statistics ? (
                          <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                            <div className="text-muted-foreground">distinct</div>
                            <div className="tabular-nums">
                              {c.statistics.distinct_count ?? "—"}
                            </div>
                            <div className="text-muted-foreground">nulls</div>
                            <div className="tabular-nums">
                              {c.statistics.null_count ?? "—"}
                            </div>
                            <div className="text-muted-foreground">null %</div>
                            <div className="tabular-nums">
                              {c.statistics.null_percentage ?? "—"}
                            </div>
                            <div className="text-muted-foreground">min</div>
                            <div className="tabular-nums truncate">
                              {c.statistics.min_value === null
                                ? "—"
                                : String(c.statistics.min_value)}
                            </div>
                            <div className="text-muted-foreground">max</div>
                            <div className="tabular-nums truncate">
                              {c.statistics.max_value === null
                                ? "—"
                                : String(c.statistics.max_value)}
                            </div>
                          </div>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <div className="text-sm text-muted-foreground">Нет данных</div>
            )}
          </div>
        </ScrollArea>
      </SheetContent>
    </Sheet>
  );
}
