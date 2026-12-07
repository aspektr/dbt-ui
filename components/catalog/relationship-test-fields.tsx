"use client";

import { useMemo, useState } from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { CatalogObjectRecord } from "@/lib/catalog/editor-types";
import { cn } from "@/lib/utils";

export function modelNameFromRef(value: string) {
  return value.match(/^ref\(\s*['"]([^'"]+)['"]\s*\)$/)?.[1] ?? "";
}

export function ModelReferenceSelect({
  models,
  to,
  onChange,
}: {
  models: CatalogObjectRecord[];
  to: string;
  onChange: (to: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const selectedName = modelNameFromRef(to);
  const selectedModel = models.find((model) => model.technical_name === selectedName);
  const normalizedQuery = query.trim().toLocaleLowerCase("ru-RU");
  const filteredModels = useMemo(
    () => models.filter((model) => {
      if (!normalizedQuery) return true;
      return model.technical_name.toLocaleLowerCase("ru-RU").startsWith(normalizedQuery)
        || model.name.toLocaleLowerCase("ru-RU").startsWith(normalizedQuery);
    }),
    [models, normalizedQuery],
  );

  return (
    <Popover open={open} onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery("");
      }}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            aria-label="Связанная модель"
            className="w-full justify-between font-normal"
          >
            <span className="truncate">
              {selectedModel ? `${selectedModel.name} · ${selectedModel.technical_name}` : "Выберите модель"}
            </span>
            <ChevronsUpDown className="ml-2 size-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-(--radix-popover-trigger-width) p-0" align="start">
          <Command shouldFilter={false}>
            <CommandInput
              value={query}
              onValueChange={setQuery}
              placeholder="Начните вводить имя модели"
            />
            <CommandList>
              <CommandEmpty>Модели не найдены.</CommandEmpty>
              {filteredModels.map((model) => (
                <CommandItem
                  key={model.id}
                  value={model.technical_name}
                  onSelect={() => {
                    onChange(`ref('${model.technical_name}')`);
                    setOpen(false);
                    setQuery("");
                  }}
                >
                  <Check className={cn("size-4", selectedName === model.technical_name ? "opacity-100" : "opacity-0")} />
                  <span className="truncate">{model.name}</span>
                  <span className="ml-auto truncate font-mono text-xs text-muted-foreground">{model.technical_name}</span>
                </CommandItem>
              ))}
            </CommandList>
          </Command>
        </PopoverContent>
    </Popover>
  );
}

export function RelationshipTestFields({
  models,
  to,
  field,
  onChange,
}: {
  models: CatalogObjectRecord[];
  to: string;
  field: string;
  onChange: (value: { to: string; field: string }) => void;
}) {
  const selectedName = modelNameFromRef(to);
  const selectedModel = models.find((model) => model.technical_name === selectedName);

  return (
    <div className="grid gap-2 md:grid-cols-2">
      <ModelReferenceSelect models={models} to={to} onChange={(next) => onChange({ to: next, field: "" })} />

      <Select
        value={field || undefined}
        disabled={!selectedModel}
        onValueChange={(next) => onChange({ to, field: next })}
      >
        <SelectTrigger className="w-full" aria-label="Поле связанной модели">
          <SelectValue placeholder={selectedModel ? "Выберите поле" : "Сначала выберите модель"} />
        </SelectTrigger>
        <SelectContent>
          {selectedModel?.columns.map((column) => (
            <SelectItem key={column.id ?? column.name} value={column.name}>{column.name}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
