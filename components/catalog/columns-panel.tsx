"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { CatalogColumnInput, DictionaryValue } from "@/lib/catalog/editor-types";

const byName = new Intl.Collator("ru", { sensitivity: "base", numeric: true });

function toggle(values: string[], value: string) {
  return values.includes(value) ? values.filter(item => item !== value) : [...values, value];
}

function Swatch({ color }: { color: string }) {
  return <span aria-hidden className="size-3 shrink-0 rounded-full border border-current"
    style={{ backgroundColor: color || "var(--muted-foreground)" }} />;
}

export function ColumnsPanel({ columns, types, addColumn, children }: {
  columns: CatalogColumnInput[];
  types: DictionaryValue[];
  addColumn: () => string;
  children: (column: CatalogColumnInput, index: number) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [colors, setColors] = useState<string[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const focusId = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (focusId.current) {
      document.getElementById(`column-name-${focusId.current}`)?.focus();
      focusId.current = null;
    }
  }, [columns]);

  function reset() {
    setColors([]);
    setSelected([]);
  }
  function add() {
    reset();
    setOpen(true);
    focusId.current = addColumn();
  }
  const addButton = <Button type="button" onClick={add}><Plus />Колонка</Button>;
  const header = <CardHeader className="flex-row items-center justify-between">
    <CardTitle><button type="button" aria-expanded={open} className="flex items-center gap-2" onClick={() => setOpen(!open)}>
      <ChevronDown className={open ? "size-4" : "size-4 -rotate-90"} />Колонки ({columns.length})
    </button></CardTitle>{addButton}
  </CardHeader>;
  if (!open) return <Card>{header}</Card>;

  const typesById = new Map(types.map(type => [type.id, type]));
  const groups = new Map<string, Set<string>>();
  const rows = columns.map((column, index) => {
    const type = typesById.get(column.column_type_id ?? "");
    const color = type?.color ?? "";
    const codes = groups.get(color) ?? new Set<string>();
    codes.add(type?.code ?? "Без типа");
    groups.set(color, codes);
    return { column, index, id: column.id!, color, type, name: column.name.trim() || `Колонка ${index + 1}` };
  });
  const activeColors = colors.filter(color => groups.has(color));
  const cloud = rows.filter(row => !activeColors.length || activeColors.includes(row.color));
  const hasSelection = cloud.some(row => selected.includes(row.id));
  const visible = hasSelection ? cloud.filter(row => selected.includes(row.id)) : cloud;

  return <Card>{header}<CardContent className="space-y-4">
    {columns.length === 0 ? <p className="text-sm text-muted-foreground">Колонки пока не добавлены.</p> : <>
      <div role="group" aria-label="Фильтр по цвету типа" className="flex flex-wrap items-center gap-2">
        {[...groups].map(([color, codes]) => <Button key={color} type="button" size="sm"
          variant={activeColors.includes(color) ? "default" : "outline"} aria-pressed={activeColors.includes(color)}
          onClick={() => {
            const next = toggle(activeColors, color);
            setColors(next);
            setSelected(selected.filter(id => rows.some(row => row.id === id && (!next.length || next.includes(row.color)))));
          }}>
          <Swatch color={color} />{[...codes].sort(byName.compare).join(", ")}
        </Button>)}
        <Button type="button" variant="ghost" size="sm" disabled={!activeColors.length && !hasSelection} onClick={reset}>Сбросить</Button>
      </div>
      <div role="group" aria-label="Фильтр по названию колонки" className="flex flex-wrap gap-1.5">
        {[...cloud].sort((a, b) => byName.compare(a.name, b.name)).map(row =>
          <Button key={row.id} type="button" size="sm" className="h-auto max-w-full whitespace-normal break-all"
            title={row.type?.label ?? "Без типа"} aria-pressed={selected.includes(row.id)}
            variant={selected.includes(row.id) ? "default" : "outline"} onClick={() => setSelected(toggle(selected, row.id))}>
            <Swatch color={row.color} />{row.name}
          </Button>)}
      </div>
      {visible.map(row => children(row.column, row.index))}
      <div className="flex justify-end">{addButton}</div>
    </>}
  </CardContent></Card>;
}
