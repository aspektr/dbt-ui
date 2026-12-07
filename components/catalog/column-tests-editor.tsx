"use client";

import type { ReactNode } from "react";
import { CircleQuestionMark } from "lucide-react";
import { CommaSeparatedInput } from "@/components/catalog/comma-separated-input";
import { RelationshipTestFields } from "@/components/catalog/relationship-test-fields";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import type { CatalogColumnInput, CatalogObjectRecord, CatalogTestCode } from "@/lib/catalog/editor-types";

const TESTS: Array<{ code: CatalogTestCode; description: string }> = [
  { code: "not_null", description: "Проверяет, что колонка не содержит NULL." },
  { code: "unique", description: "Проверяет уникальность всех значений колонки." },
  { code: "accepted_values", description: "Проверяет, что колонка содержит только указанные допустимые значения." },
  { code: "relationships", description: "Проверяет ссылочную целостность: каждое значение должно существовать в поле выбранной модели." },
  { code: "dbt_utils.expression_is_true", description: "Проверяет SQL-условие для каждого значения колонки, например «>= 0»." },
  { code: "dbt_utils.at_least_one", description: "Проверяет, что в колонке есть хотя бы одно значение, отличное от NULL." },
  { code: "dbt_utils.not_constant", description: "Проверяет, что колонка содержит не одно и то же значение во всех строках." },
  { code: "dbt_utils.not_empty_string", description: "Проверяет, что строковая колонка не содержит пустых строк." },
  { code: "dbt_utils.cardinality_equality", description: "Сравнивает число уникальных значений с выбранной колонкой другой модели." },
  { code: "dbt_utils.not_null_proportion", description: "Проверяет, что доля непустых значений находится в заданном диапазоне от 0 до 1." },
  { code: "dbt_utils.not_accepted_values", description: "Проверяет, что колонка не содержит ни одного из запрещённых значений." },
  { code: "dbt_utils.relationships_where", description: "Проверяет ссылочную целостность с дополнительными SQL-условиями для исходной и целевой моделей." },
  { code: "dbt_utils.sequential_values", description: "Проверяет последовательность чисел или дат с заданным интервалом." },
  { code: "dbt_utils.accepted_range", description: "Проверяет, что значения колонки находятся между указанными минимальной и максимальной границами." },
];

function stringArgument(test: CatalogColumnInput["tests"][number] | undefined, key: string) {
  return String(test?.arguments?.[key] ?? "");
}

function listArgument(test: CatalogColumnInput["tests"][number] | undefined, key: string) {
  const value = test?.arguments?.[key];
  if (Array.isArray(value)) return value.map(String);
  if (typeof value === "string") return value.split(",").map((item) => item.trim()).filter(Boolean);
  return [];
}

function TestParameters({ code, children }: { code: CatalogTestCode; children: ReactNode }) {
  return (
    <fieldset className="space-y-3 rounded-lg border border-border p-3">
      <legend className="px-1 text-sm font-medium">
        Параметры: <span className="font-mono text-xs">{code}</span>
      </legend>
      {children}
    </fieldset>
  );
}

export function ColumnTestsEditor({
  column,
  models,
  onChange,
}: {
  column: CatalogColumnInput;
  models: CatalogObjectRecord[];
  onChange: (tests: CatalogColumnInput["tests"]) => void;
}) {
  function findTest(code: CatalogTestCode) {
    return column.tests.find((test) => test.code === code);
  }

  function toggle(code: CatalogTestCode, checked: boolean) {
    onChange(checked
      ? [...column.tests, { code, arguments: {} }]
      : column.tests.filter((test) => test.code !== code));
  }

  function setArguments(code: CatalogTestCode, argumentsValue: Record<string, unknown>) {
    onChange(column.tests.map((test) => test.code === code
      ? { ...test, arguments: argumentsValue }
      : test));
  }

  function patchArguments(code: CatalogTestCode, patch: Record<string, unknown>) {
    setArguments(code, { ...findTest(code)?.arguments, ...patch });
  }

  function valuesInput(code: "accepted_values" | "dbt_utils.not_accepted_values", placeholder: string) {
    return (
      <CommaSeparatedInput
        placeholder={placeholder}
        values={listArgument(findTest(code), "values")}
        onChange={(values) => setArguments(code, { values })}
      />
    );
  }

  function groupingInput(code: CatalogTestCode) {
    return (
      <CommaSeparatedInput
        placeholder="Группировать по колонкам через запятую (необязательно)"
        values={listArgument(findTest(code), "group_by_columns")}
        onChange={(groupByColumns) => patchArguments(code, { group_by_columns: groupByColumns })}
      />
    );
  }

  return (
    <div className="space-y-3">
      <Label>Тесты</Label>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {TESTS.map((test) => (
          <div key={test.code} className="flex min-w-0 items-center gap-2">
            <Label className="flex min-w-0 items-center gap-2 font-normal">
              <Checkbox
                checked={Boolean(findTest(test.code))}
                onCheckedChange={(checked) => toggle(test.code, checked === true)}
              />
              <span className="truncate font-mono text-xs">{test.code}</span>
            </Label>
            <Popover>
              <PopoverTrigger asChild>
                <Button type="button" variant="ghost" size="icon-xs" aria-label={`Описание теста ${test.code}`}>
                  <CircleQuestionMark />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="max-w-xs" side="top">
                <p className="font-mono text-xs font-medium">{test.code}</p>
                <p className="mt-1 text-sm text-muted-foreground">{test.description}</p>
              </PopoverContent>
            </Popover>
          </div>
        ))}
      </div>

      {findTest("accepted_values") ? <TestParameters code="accepted_values">{valuesInput("accepted_values", "Допустимые значения через запятую")}</TestParameters> : null}
      {findTest("relationships") ? (
        <TestParameters code="relationships">
          <RelationshipTestFields
            models={models}
            to={stringArgument(findTest("relationships"), "to")}
            field={stringArgument(findTest("relationships"), "field")}
            onChange={(value) => setArguments("relationships", value)}
          />
        </TestParameters>
      ) : null}
      {findTest("dbt_utils.expression_is_true") ? (
        <TestParameters code="dbt_utils.expression_is_true">
          <Input
            placeholder="SQL-условие, например >= 0"
            value={stringArgument(findTest("dbt_utils.expression_is_true"), "expression")}
            onChange={(event) => setArguments("dbt_utils.expression_is_true", { expression: event.target.value })}
          />
        </TestParameters>
      ) : null}
      {findTest("dbt_utils.at_least_one") ? <TestParameters code="dbt_utils.at_least_one">{groupingInput("dbt_utils.at_least_one")}</TestParameters> : null}
      {findTest("dbt_utils.not_constant") ? <TestParameters code="dbt_utils.not_constant">{groupingInput("dbt_utils.not_constant")}</TestParameters> : null}
      {findTest("dbt_utils.not_empty_string") ? (
        <TestParameters code="dbt_utils.not_empty_string">
          <Label className="flex items-center gap-2 font-normal">
            <Switch
              checked={findTest("dbt_utils.not_empty_string")?.arguments?.trim_whitespace !== false}
              onCheckedChange={(checked) => setArguments("dbt_utils.not_empty_string", { trim_whitespace: checked })}
            />
            Обрезать пробелы перед проверкой
          </Label>
        </TestParameters>
      ) : null}
      {findTest("dbt_utils.cardinality_equality") ? (
        <TestParameters code="dbt_utils.cardinality_equality">
          <RelationshipTestFields
            models={models}
            to={stringArgument(findTest("dbt_utils.cardinality_equality"), "to")}
            field={stringArgument(findTest("dbt_utils.cardinality_equality"), "field")}
            onChange={(value) => setArguments("dbt_utils.cardinality_equality", value)}
          />
        </TestParameters>
      ) : null}
      {findTest("dbt_utils.not_null_proportion") ? (
        <TestParameters code="dbt_utils.not_null_proportion">
          <div className="grid gap-2 md:grid-cols-2">
            <Input type="number" min="0" max="1" step="0.01" placeholder="Минимальная доля, например 0.95" value={stringArgument(findTest("dbt_utils.not_null_proportion"), "at_least")} onChange={(event) => patchArguments("dbt_utils.not_null_proportion", { at_least: event.target.value ? Number(event.target.value) : "" })} />
            <Input type="number" min="0" max="1" step="0.01" placeholder="Максимальная доля, по умолчанию 1" value={stringArgument(findTest("dbt_utils.not_null_proportion"), "at_most")} onChange={(event) => patchArguments("dbt_utils.not_null_proportion", { at_most: event.target.value ? Number(event.target.value) : "" })} />
          </div>
          {groupingInput("dbt_utils.not_null_proportion")}
        </TestParameters>
      ) : null}
      {findTest("dbt_utils.not_accepted_values") ? <TestParameters code="dbt_utils.not_accepted_values">{valuesInput("dbt_utils.not_accepted_values", "Запрещённые значения через запятую")}</TestParameters> : null}
      {findTest("dbt_utils.relationships_where") ? (
        <TestParameters code="dbt_utils.relationships_where">
          <RelationshipTestFields
            models={models}
            to={stringArgument(findTest("dbt_utils.relationships_where"), "to")}
            field={stringArgument(findTest("dbt_utils.relationships_where"), "field")}
            onChange={(value) => patchArguments("dbt_utils.relationships_where", value)}
          />
          <div className="grid gap-2 md:grid-cols-2">
            <Input placeholder="Условие исходной модели" value={stringArgument(findTest("dbt_utils.relationships_where"), "from_condition")} onChange={(event) => patchArguments("dbt_utils.relationships_where", { from_condition: event.target.value })} />
            <Input placeholder="Условие целевой модели" value={stringArgument(findTest("dbt_utils.relationships_where"), "to_condition")} onChange={(event) => patchArguments("dbt_utils.relationships_where", { to_condition: event.target.value })} />
          </div>
        </TestParameters>
      ) : null}
      {findTest("dbt_utils.sequential_values") ? (
        <TestParameters code="dbt_utils.sequential_values">
          <div className="grid gap-2 md:grid-cols-2">
            <Input type="number" step="any" placeholder="Интервал, по умолчанию 1" value={stringArgument(findTest("dbt_utils.sequential_values"), "interval")} onChange={(event) => patchArguments("dbt_utils.sequential_values", { interval: event.target.value ? Number(event.target.value) : "" })} />
            <Input placeholder="Единица даты: hour, day… (необязательно)" value={stringArgument(findTest("dbt_utils.sequential_values"), "datepart")} onChange={(event) => patchArguments("dbt_utils.sequential_values", { datepart: event.target.value })} />
          </div>
          {groupingInput("dbt_utils.sequential_values")}
        </TestParameters>
      ) : null}
      {findTest("dbt_utils.accepted_range") ? (
        <TestParameters code="dbt_utils.accepted_range">
          <div className="grid gap-2 md:grid-cols-2">
            <Input placeholder="Минимум (значение или SQL-выражение)" value={stringArgument(findTest("dbt_utils.accepted_range"), "min_value")} onChange={(event) => patchArguments("dbt_utils.accepted_range", { min_value: event.target.value })} />
            <Input placeholder="Максимум (значение или SQL-выражение)" value={stringArgument(findTest("dbt_utils.accepted_range"), "max_value")} onChange={(event) => patchArguments("dbt_utils.accepted_range", { max_value: event.target.value })} />
          </div>
          <Label className="flex items-center gap-2 font-normal">
            <Switch checked={findTest("dbt_utils.accepted_range")?.arguments?.inclusive !== false} onCheckedChange={(checked) => patchArguments("dbt_utils.accepted_range", { inclusive: checked })} />
            Включать границы диапазона
          </Label>
        </TestParameters>
      ) : null}
    </div>
  );
}
