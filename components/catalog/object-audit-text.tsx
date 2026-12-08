import type { ObjectAudit } from "@/lib/catalog/editor-types";

const dateFormat = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit",
});

export function ObjectAuditText({ audit }: { audit: ObjectAudit }) {
  return (
    <div className="space-y-1 text-sm text-muted-foreground">
      <p>Создал: {audit.created_by ?? "автор неизвестен"} · <time dateTime={audit.created_at}>{dateFormat.format(new Date(audit.created_at))}</time></p>
      <p>Последнее изменение: {audit.updated_by ?? "автор неизвестен"} · <time dateTime={audit.updated_at}>{dateFormat.format(new Date(audit.updated_at))}</time></p>
    </div>
  );
}
