import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { TableHit } from "@/lib/catalog/types";
import { FavoriteButton } from "./favorites";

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

export function TableCard({
  item,
  onOpen,
}: {
  item: TableHit;
  onOpen: () => void;
}) {
  const piiWarn = item.contains_pii || item.pii_classification !== "none";

  return (
    <Card className="relative shadow-none hover:bg-accent/40 transition-colors">
      <CardHeader className="flex items-start gap-2 px-4">
        <div className="flex min-w-0 flex-1 flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="font-medium truncate">
              <button type="button" onClick={onOpen} className="text-left after:absolute after:inset-0 after:rounded-xl">
                {item.source === "manual" ? item.name : item.qualified_name}
              </button>
            </div>
            {item.technical_name ? (
              <div className="mt-0.5 text-xs font-mono text-muted-foreground truncate">
                dbt: {item.technical_name}
              </div>
            ) : null}
            {item.description ? (
              <div className="mt-1 text-sm text-muted-foreground line-clamp-2">
                {item.description}
              </div>
            ) : (
              <div className="mt-1 text-sm text-muted-foreground">Нет описания</div>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant={piiWarn ? "outline" : "secondary"}
              className={
                piiWarn ? "border-destructive/40 text-destructive" : undefined
              }
            >
              {piiWarn ? `PII: ${item.pii_classification}` : "PII: нет"}
            </Badge>
            <Badge variant="secondary">Конфиденциальные данные: {item.contains_confidential_data ? "да" : "нет"}</Badge>
          </div>
        </div>
        {item.object_id && <FavoriteButton id={item.object_id} name={item.name} />}
      </CardHeader>
      <CardContent className="p-4 pt-3">
        <div className="flex flex-wrap gap-1">
          {item.domain ? <Badge variant="secondary">Домен: {item.domain}</Badge> : null}
          {item.owner ? <Badge variant="secondary">{item.source_name ? "Владелец системы" : "Владелец"}: {item.owner}</Badge> : null}
          {item.steward ? <Badge variant="secondary">Стьюард: {item.steward}</Badge> : null}
          {item.layer ? <Badge variant="secondary">Слой: {item.layer}</Badge> : null}
          {item.environment ? <Badge variant="secondary">Среда: {item.environment}</Badge> : null}
          {item.department ? <Badge variant="secondary">Технологический стек: {item.department}</Badge> : null}
          {item.status ? <Badge variant="outline">Статус: {item.status}</Badge> : null}
        </div>

        <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
          <div className="text-muted-foreground">Новых строк</div>
          <div className="tabular-nums">{item.row_count_bucket ?? item.row_count ?? "—"}</div>
          <div className="text-muted-foreground">Период поступления</div>
          <div>{item.row_count_period ?? "Не выбрано"}</div>
          <div className="text-muted-foreground">Колонок</div>
          <div className="tabular-nums">{item.column_count ?? "—"}</div>
          <div className="text-muted-foreground">Профилирование</div>
          <div className="truncate">{formatDate(item.profiled_at) ?? "—"}</div>
        </div>

        {(item.entities?.length || item.processes?.length) ? (
          <div className="mt-3 space-y-1">
            {item.entities?.length ? (
              <div className="text-xs text-muted-foreground truncate">
                Entities: {item.entities.slice(0, 3).map((e) => e.name).join(", ")}
                {item.entities.length > 3 ? "…" : ""}
              </div>
            ) : null}
            {item.processes?.length ? (
              <div className="text-xs text-muted-foreground truncate">
                Processes: {item.processes.slice(0, 3).map((p) => p.name).join(", ")}
                {item.processes.length > 3 ? "…" : ""}
              </div>
            ) : null}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
