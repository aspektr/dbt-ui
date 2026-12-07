"use client";

import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { DictionaryMap } from "@/lib/catalog/editor-client";

export function RowArrivalFields({ dictionaries, bucketId, periodId, onBucketChange, onPeriodChange }: {
  dictionaries: DictionaryMap | null;
  bucketId: string | null;
  periodId: string | null;
  onBucketChange: (id: string | null) => void;
  onPeriodChange: (id: string | null) => void;
}) {
  return (
    <div className="grid gap-4 md:col-span-2 md:grid-cols-2 lg:col-span-3">
      {([
        ["row_count_bucket", "Количество новых строк", bucketId, onBucketChange],
        ["row_count_period", "Период поступления", periodId, onPeriodChange],
      ] as const).map(([category, label, value, onChange]) => (
        <div key={category} className="space-y-2">
          <Label htmlFor={category}>{label}</Label>
          <Select value={value ?? "none"} onValueChange={(next) => onChange(next === "none" ? null : next)}>
            <SelectTrigger id={category} className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Не выбрано</SelectItem>
              {(dictionaries?.[category] ?? []).filter((item) => item.is_active || item.id === value).map((item) => (
                <SelectItem key={item.id} value={item.id}>{item.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ))}
    </div>
  );
}
