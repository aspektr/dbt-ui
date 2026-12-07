"use client";

import type { ReactNode } from "react";
import { CircleQuestionMark } from "lucide-react";
import { CommaSeparatedInput } from "@/components/catalog/comma-separated-input";
import { ModelReferenceSelect } from "@/components/catalog/relationship-test-fields";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import type { CatalogColumnInput, CatalogModelTestCode, CatalogModelTestInput, CatalogObjectRecord } from "@/lib/catalog/editor-types";

const TESTS: Array<{ code: CatalogModelTestCode; description: string }> = [
  { code: "dbt_utils.equal_rowcount", description: "Проверяет, что текущая и выбранная модели содержат одинаковое количество строк." },
  { code: "dbt_utils.fewer_rows_than", description: "Проверяет, что текущая модель содержит меньше строк, чем выбранная модель." },
  { code: "dbt_utils.equality", description: "Сравнивает содержимое текущей и выбранной моделей целиком или по заданному набору колонок." },
  { code: "dbt_utils.recency", description: "Проверяет, что последнее значение даты или времени не старше заданного интервала." },
  { code: "dbt_utils.mutually_exclusive_ranges", description: "Проверяет, что диапазоны между нижней и верхней колонками разных строк не пересекаются." },
  { code: "dbt_utils.unique_combination_of_columns", description: "Проверяет уникальность выбранной комбинации колонок модели." },
];

function stringArgument(test: CatalogModelTestInput | undefined, key: string) {
  return String(test?.arguments?.[key] ?? "");
}

function listArgument(test: CatalogModelTestInput | undefined, key: string) {
  const value = test?.arguments?.[key];
  if (Array.isArray(value)) return value.map(String);
  if (typeof value === "string") return value.split(",").map((item) => item.trim()).filter(Boolean);
  return [];
}

function Parameters({ code, children }: { code: CatalogModelTestCode; children: ReactNode }) {
  return (
    <fieldset className="space-y-3 rounded-lg border border-border p-3">
      <legend className="px-1 text-sm font-medium">Параметры: <span className="font-mono text-xs">{code}</span></legend>
      {children}
    </fieldset>
  );
}

function ColumnSelect({
  columns,
  value,
  placeholder,
  onChange,
}: {
  columns: CatalogColumnInput[];
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
}) {
  return (
    <Select value={value || undefined} onValueChange={onChange}>
      <SelectTrigger className="w-full"><SelectValue placeholder={placeholder} /></SelectTrigger>
      <SelectContent>
        {columns.filter((column) => column.name.trim()).map((column) => (
          <SelectItem key={column.id ?? column.name} value={column.name}>{column.name}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function ModelTestsEditor({
  tests,
  columns,
  models,
  onChange,
}: {
  tests: CatalogModelTestInput[];
  columns: CatalogColumnInput[];
  models: CatalogObjectRecord[];
  onChange: (tests: CatalogModelTestInput[]) => void;
}) {
  const findTest = (code: CatalogModelTestCode) => tests.find((test) => test.code === code);
  const toggle = (code: CatalogModelTestCode, checked: boolean) => onChange(checked
    ? [...tests, { code, arguments: {} }]
    : tests.filter((test) => test.code !== code));
  const setArguments = (code: CatalogModelTestCode, value: Record<string, unknown>) => onChange(
    tests.map((test) => test.code === code ? { ...test, arguments: value } : test),
  );
  const patchArguments = (code: CatalogModelTestCode, patch: Record<string, unknown>) => setArguments(
    code,
    { ...findTest(code)?.arguments, ...patch },
  );
  const commaList = (code: CatalogModelTestCode, key: string, placeholder: string) => (
    <CommaSeparatedInput
      placeholder={placeholder}
      values={listArgument(findTest(code), key)}
      onChange={(values) => patchArguments(code, { [key]: values })}
    />
  );
  const comparison = (code: CatalogModelTestCode, withGrouping = false) => (
    <Parameters code={code}>
      <ModelReferenceSelect models={models} to={stringArgument(findTest(code), "compare_model")} onChange={(value) => patchArguments(code, { compare_model: value })} />
      {withGrouping ? commaList(code, "group_by_columns", "Группировать по колонкам через запятую (необязательно)") : null}
    </Parameters>
  );

  return (
    <div className="space-y-4">
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {TESTS.map((test) => (
          <div key={test.code} className="flex min-w-0 items-center gap-2">
            <Label className="flex min-w-0 items-center gap-2 font-normal">
              <Checkbox checked={Boolean(findTest(test.code))} onCheckedChange={(checked) => toggle(test.code, checked === true)} />
              <span className="truncate font-mono text-xs">{test.code}</span>
            </Label>
            <Popover>
              <PopoverTrigger asChild>
                <Button type="button" variant="ghost" size="icon-xs" aria-label={`Описание теста ${test.code}`}><CircleQuestionMark /></Button>
              </PopoverTrigger>
              <PopoverContent className="max-w-xs" side="top">
                <p className="font-mono text-xs font-medium">{test.code}</p>
                <p className="mt-1 text-sm text-muted-foreground">{test.description}</p>
              </PopoverContent>
            </Popover>
          </div>
        ))}
      </div>

      {findTest("dbt_utils.equal_rowcount") ? comparison("dbt_utils.equal_rowcount", true) : null}
      {findTest("dbt_utils.fewer_rows_than") ? comparison("dbt_utils.fewer_rows_than", true) : null}
      {findTest("dbt_utils.equality") ? (
        <Parameters code="dbt_utils.equality">
          <ModelReferenceSelect models={models} to={stringArgument(findTest("dbt_utils.equality"), "compare_model")} onChange={(value) => patchArguments("dbt_utils.equality", { compare_model: value })} />
          <div className="grid gap-2 md:grid-cols-2">
            {commaList("dbt_utils.equality", "compare_columns", "Сравниваемые колонки через запятую")}
            {commaList("dbt_utils.equality", "exclude_columns", "Исключаемые колонки через запятую")}
          </div>
          <Input type="number" min="0" step="1" placeholder="Точность чисел (необязательно)" value={stringArgument(findTest("dbt_utils.equality"), "precision")} onChange={(event) => patchArguments("dbt_utils.equality", { precision: event.target.value ? Number(event.target.value) : "" })} />
        </Parameters>
      ) : null}
      {findTest("dbt_utils.recency") ? (
        <Parameters code="dbt_utils.recency">
          <div className="grid gap-2 md:grid-cols-3">
            <ColumnSelect columns={columns} value={stringArgument(findTest("dbt_utils.recency"), "field")} placeholder="Поле даты/времени" onChange={(value) => patchArguments("dbt_utils.recency", { field: value })} />
            <Input placeholder="Единица: hour, day…" value={stringArgument(findTest("dbt_utils.recency"), "datepart")} onChange={(event) => patchArguments("dbt_utils.recency", { datepart: event.target.value })} />
            <Input type="number" min="0" step="any" placeholder="Интервал" value={stringArgument(findTest("dbt_utils.recency"), "interval")} onChange={(event) => patchArguments("dbt_utils.recency", { interval: event.target.value ? Number(event.target.value) : "" })} />
          </div>
          {commaList("dbt_utils.recency", "group_by_columns", "Группировать по колонкам через запятую (необязательно)")}
        </Parameters>
      ) : null}
      {findTest("dbt_utils.mutually_exclusive_ranges") ? (
        <Parameters code="dbt_utils.mutually_exclusive_ranges">
          <div className="grid gap-2 md:grid-cols-2">
            <ColumnSelect columns={columns} value={stringArgument(findTest("dbt_utils.mutually_exclusive_ranges"), "lower_bound_column")} placeholder="Нижняя граница" onChange={(value) => patchArguments("dbt_utils.mutually_exclusive_ranges", { lower_bound_column: value })} />
            <ColumnSelect columns={columns} value={stringArgument(findTest("dbt_utils.mutually_exclusive_ranges"), "upper_bound_column")} placeholder="Верхняя граница" onChange={(value) => patchArguments("dbt_utils.mutually_exclusive_ranges", { upper_bound_column: value })} />
            <ColumnSelect columns={columns} value={stringArgument(findTest("dbt_utils.mutually_exclusive_ranges"), "partition_by")} placeholder="Группировка (необязательно)" onChange={(value) => patchArguments("dbt_utils.mutually_exclusive_ranges", { partition_by: value })} />
            <Select value={stringArgument(findTest("dbt_utils.mutually_exclusive_ranges"), "gaps") || "allowed"} onValueChange={(value) => patchArguments("dbt_utils.mutually_exclusive_ranges", { gaps: value })}>
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="allowed">Разрывы разрешены</SelectItem>
                <SelectItem value="not_allowed">Разрывы запрещены</SelectItem>
                <SelectItem value="required">Разрывы обязательны</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Label className="flex items-center gap-2 font-normal"><Switch checked={findTest("dbt_utils.mutually_exclusive_ranges")?.arguments?.zero_length_range_allowed === true} onCheckedChange={(checked) => patchArguments("dbt_utils.mutually_exclusive_ranges", { zero_length_range_allowed: checked })} />Разрешить диапазоны нулевой длины</Label>
        </Parameters>
      ) : null}
      {findTest("dbt_utils.unique_combination_of_columns") ? (
        <Parameters code="dbt_utils.unique_combination_of_columns">
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {columns.filter((column) => column.name.trim()).map((column) => {
              const selected = (findTest("dbt_utils.unique_combination_of_columns")?.arguments?.combination_of_columns as string[] | undefined) ?? [];
              return <Label key={column.id ?? column.name} className="flex items-center gap-2 font-normal"><Checkbox checked={selected.includes(column.name)} onCheckedChange={(checked) => patchArguments("dbt_utils.unique_combination_of_columns", { combination_of_columns: checked ? [...selected, column.name] : selected.filter((name) => name !== column.name) })} />{column.name}</Label>;
            })}
          </div>
          <Label className="flex items-center gap-2 font-normal"><Switch checked={findTest("dbt_utils.unique_combination_of_columns")?.arguments?.quote_columns === true} onCheckedChange={(checked) => patchArguments("dbt_utils.unique_combination_of_columns", { quote_columns: checked })} />Экранировать имена колонок</Label>
        </Parameters>
      ) : null}
    </div>
  );
}
