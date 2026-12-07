"use client";

import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type {
  CatalogConsumerInput,
  ConsumerDirectoryValue,
  DictionaryValue,
} from "@/lib/catalog/editor-types";

type ConsumerSelectProps = {
  value: CatalogConsumerInput;
  consumers: ConsumerDirectoryValue[];
  consumerTypes: DictionaryValue[];
  unavailableIds?: string[];
  onChange: (value: CatalogConsumerInput) => void;
  onRemove: () => void;
};

export function ConsumerSelect({
  value,
  consumers,
  consumerTypes,
  unavailableIds = [],
  onChange,
  onRemove,
}: ConsumerSelectProps) {
  const types = consumerTypes.filter((type) => type.is_active || type.id === value.type_id);
  const filteredConsumers = consumers.filter(
    (consumer) =>
      consumer.type_id === value.type_id &&
      (consumer.is_active || consumer.id === value.consumer_id),
  );

  return (
    <div className="grid gap-3 rounded-lg border border-border p-3 md:grid-cols-[1fr_1fr_auto] md:items-end">
      <div className="space-y-2">
        <Label>Тип потребителя</Label>
        <Select
          value={value.type_id || "none"}
          onValueChange={(typeId) =>
            onChange({ consumer_id: "", name: "", type_id: typeId === "none" ? "" : typeId })
          }
        >
          <SelectTrigger className="w-full"><SelectValue placeholder="Выберите тип" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="none">Не выбрано</SelectItem>
            {types.map((type) => <SelectItem key={type.id} value={type.id}>{type.label}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <Label>Потребитель</Label>
        <Select
          disabled={!value.type_id}
          value={value.consumer_id || "none"}
          onValueChange={(consumerId) => {
            const consumer = consumers.find((item) => item.id === consumerId);
            onChange(consumer
              ? { consumer_id: consumer.id, name: consumer.name, type_id: consumer.type_id }
              : { ...value, consumer_id: "", name: "" });
          }}
        >
          <SelectTrigger className="w-full"><SelectValue placeholder="Выберите потребителя" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="none">Не выбрано</SelectItem>
            {filteredConsumers.map((consumer) => (
              <SelectItem
                key={consumer.id}
                value={consumer.id}
                disabled={unavailableIds.includes(consumer.id) && consumer.id !== value.consumer_id}
              >
                {consumer.name}{consumer.is_active ? "" : " (неактивен)"}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {value.type_id && filteredConsumers.length === 0 ? (
          <p className="text-xs text-muted-foreground">Для этого типа нет потребителей. Добавьте их в справочниках.</p>
        ) : null}
      </div>
      <Button type="button" variant="ghost" size="icon" onClick={onRemove}>
        <Trash2 />
        <span className="sr-only">Удалить потребителя</span>
      </Button>
    </div>
  );
}
