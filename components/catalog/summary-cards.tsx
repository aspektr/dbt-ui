import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { CatalogSummary } from "@/lib/catalog/types";

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Card className="shadow-none">
      <CardContent className="p-3">
        <div className="text-xs text-muted-foreground">{label}</div>
        <div className="mt-1 text-lg leading-none font-semibold tabular-nums">
          {value}
        </div>
      </CardContent>
    </Card>
  );
}

export function SummaryCards({
  summary,
  isLoading,
}: {
  summary: CatalogSummary | null;
  isLoading: boolean;
}) {
  if (isLoading && !summary) {
    return (
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <Card key={i} className="shadow-none">
            <CardContent className="p-3">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="mt-2 h-6 w-16" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  if (!summary) return null;

  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
      <Stat label="Таблиц" value={`${summary.tables.total}`} />
      <Stat label="Колонок" value={`${summary.columns.total}`} />
      <Stat label="Домены" value={`${summary.domains}`} />
      <Stat label="Таблиц с PII" value={`${summary.tables.with_pii}`} />
    </div>
  );
}
