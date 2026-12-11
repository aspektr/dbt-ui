"use client";

import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import type { ConsumerDirectoryValue, DictionaryValue } from "@/lib/catalog/editor-types";
import {
  addConsumer,
  getConsumers,
  getDictionaries,
  patchConsumer,
} from "@/lib/catalog/editor-client";

export function ConsumerManager({ readOnly }: { readOnly: boolean }) {
  const [consumers, setConsumers] = useState<ConsumerDirectoryValue[]>([]);
  const [types, setTypes] = useState<DictionaryValue[]>([]);
  const [name, setName] = useState("");
  const [typeId, setTypeId] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function reload() {
    const [consumerData, dictionaries] = await Promise.all([
      getConsumers(true),
      getDictionaries(true),
    ]);
    setConsumers(consumerData);
    setTypes(dictionaries.consumer_type);
    setTypeId((current) => current || dictionaries.consumer_type.find((item) => item.is_active)?.id || "");
  }

  useEffect(() => {
    reload().catch((reason) => setError(reason instanceof Error ? reason.message : "Ошибка загрузки потребителей"));
  }, []);

  async function add() {
    setSaving(true);
    setError(null);
    try {
      await addConsumer({ name, type_id: typeId });
      setName("");
      await reload();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Не удалось добавить потребителя");
    } finally {
      setSaving(false);
    }
  }

  async function update(id: string, patch: { name?: string; type_id?: string; is_active?: boolean }) {
    setError(null);
    try {
      await patchConsumer(id, patch);
      await reload();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Не удалось изменить потребителя");
      await reload();
    }
  }

  return (
    <section className="space-y-6" aria-labelledby="consumers-directory-title">
      <div>
        <h2 id="consumers-directory-title" className="text-xl font-semibold">Потребители</h2>
        <p className="mt-1 text-sm text-muted-foreground">Централизованный список пользователей, групп, BI-инструментов и IT-систем.</p>
      </div>
      {error ? <Alert variant="destructive"><AlertTitle>Ошибка</AlertTitle><AlertDescription>{error}</AlertDescription></Alert> : null}
      <Card>
        <CardHeader><CardTitle>Новый потребитель</CardTitle><CardDescription>Потребителя можно будет прикреплять к нескольким витринам.</CardDescription></CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-[1fr_1fr_auto] md:items-end">
          <div className="space-y-2"><Label htmlFor="consumer-name">Название</Label><Input id="consumer-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Например, Power BI" /></div>
          <div className="space-y-2"><Label>Тип</Label><Select disabled={readOnly} value={typeId} onValueChange={setTypeId}><SelectTrigger className="w-full"><SelectValue placeholder="Выберите тип" /></SelectTrigger><SelectContent>{types.filter((type) => type.is_active).map((type) => <SelectItem key={type.id} value={type.id}>{type.label}</SelectItem>)}</SelectContent></Select></div>
          <Button disabled={!name.trim() || !typeId || saving} onClick={add}><Plus />Добавить</Button>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Список потребителей</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {consumers.map((consumer) => (
            <div key={consumer.id} className="grid gap-3 rounded-lg border border-border p-3 md:grid-cols-[1fr_1fr_auto] md:items-center">
              <Input
                key={`${consumer.id}-${consumer.name}`}
                defaultValue={consumer.name}
                aria-label={`Название потребителя ${consumer.name}`}
                onBlur={(event) => {
                  const nextName = event.target.value.trim();
                  if (nextName && nextName !== consumer.name) void update(consumer.id, { name: nextName });
                }}
              />
              <Select disabled={readOnly} value={consumer.type_id} onValueChange={(nextTypeId) => void update(consumer.id, { type_id: nextTypeId })}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>{types.filter((type) => type.is_active || type.id === consumer.type_id).map((type) => <SelectItem key={type.id} value={type.id}>{type.label}</SelectItem>)}</SelectContent>
              </Select>
              <div className="flex items-center gap-2"><Label htmlFor={`consumer-active-${consumer.id}`} className="font-normal">Активно</Label><Switch id={`consumer-active-${consumer.id}`} checked={consumer.is_active} onCheckedChange={(checked) => void update(consumer.id, { is_active: checked })} /></div>
            </div>
          ))}
          {consumers.length === 0 ? <p className="text-sm text-muted-foreground">Потребители пока не добавлены.</p> : null}
        </CardContent>
      </Card>
    </section>
  );
}
