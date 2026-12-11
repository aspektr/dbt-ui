"use client";

import { FavoriteButton } from "./favorites";

import { useEffect, useMemo, useState } from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { ObjectDetails } from "./object-details";
import { Skeleton } from "@/components/ui/skeleton";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import type { TableDetails } from "@/lib/catalog/types";
import { getTableDetails } from "@/lib/catalog/client";

export function TableDetailsSheet({
  open,
  onOpenChange,
  table,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  table: { objectId?: string; database: string; schema: string; name: string; source?: "snapshot" | "manual" } | null;
}) {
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

    getTableDetails(table.database, table.schema, table.name, ac.signal, table.objectId)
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

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-xl p-0">
        <div className="p-4">
          <SheetHeader className="flex-row items-start justify-between gap-2 pr-8">
            <SheetTitle className="min-w-0 break-words text-base">
              {table
                ? table.source === "manual"
                  ? table.name
                  : `${table.database}.${table.schema}.${table.name}`
                : "Таблица"}
            </SheetTitle>
            {table?.objectId && <FavoriteButton id={table.objectId} name={table.name} />}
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
              <ObjectDetails key={details.object_id ?? key} details={details} />
            ) : (
              <div className="text-sm text-muted-foreground">Нет данных</div>
            )}
          </div>
        </ScrollArea>
      </SheetContent>
    </Sheet>
  );
}
