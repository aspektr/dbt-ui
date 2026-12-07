"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, Save, Trash2 } from "lucide-react";
import { AppHeader } from "@/components/catalog/app-header";
import { ColumnTestsEditor } from "@/components/catalog/column-tests-editor";
import { ModelTestsEditor } from "@/components/catalog/model-tests-editor";
import { RowArrivalFields } from "@/components/catalog/row-arrival-fields";
import { ConsumerSelect } from "@/components/catalog/consumer-select";
import { DeleteObjectDialog } from "@/components/catalog/delete-object-dialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import type {
  CatalogColumnInput,
  CatalogObjectInput,
  CatalogObjectRecord,
  ConsumerDirectoryValue,
  DictionaryCategory,
} from "@/lib/catalog/editor-types";
import {
  getCatalogObject,
  getCatalogObjects,
  getConsumers,
  getDictionaries,
  saveCatalogObject,
  type DictionaryMap,
} from "@/lib/catalog/editor-client";

const EMPTY: CatalogObjectInput = {
  name: "",
  technical_name: "",
  description: "",
  row_count_bucket_id: null,
  row_count_period_id: null,
  steward_id: null,
  owner_id: null,
  tech_user_id: null,
  layer_id: null,
  environment_id: null,
  department_id: null,
  domain_id: null,
  status_id: "status-planned",
  contains_pii: false,
  contains_confidential_data: false,
  entity_ids: [],
  process_ids: [],
  consumers: [],
  model_tests: [],
  columns: [],
};

const EMPTY_COLUMN: CatalogColumnInput = {
  name: "",
  description: "",
  data_type_id: null,
  column_type_id: null,
  nullable: true,
  contains_pii: false,
  tests: [],
};

function DictionarySelect({
  dictionaries,
  category,
  value,
  onChange,
  placeholder,
}: {
  dictionaries: DictionaryMap | null;
  category: DictionaryCategory;
  value: string | null;
  onChange: (value: string | null) => void;
  placeholder: string;
}) {
  return (
    <Select value={value ?? "none"} onValueChange={(next) => onChange(next === "none" ? null : next)}>
      <SelectTrigger className="w-full" aria-label={placeholder}><SelectValue placeholder={placeholder} /></SelectTrigger>
      <SelectContent>
        <SelectItem value="none">Не выбрано</SelectItem>
        {(dictionaries?.[category] ?? []).map((item) => (
          <SelectItem key={item.id} value={item.id} disabled={!item.is_active && item.id !== value}>{category === "column_type" ? `${item.code} — ${item.label}` : item.label}{!item.is_active ? " (неактивно)" : ""}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function DictionaryChecks({
  dictionaries,
  category,
  selected,
  onChange,
}: {
  dictionaries: DictionaryMap | null;
  category: "entity" | "process";
  selected: string[];
  onChange: (ids: string[]) => void;
}) {
  return (
    <div className="grid max-h-40 gap-2 overflow-y-auto rounded-lg border border-border p-3 md:grid-cols-2">
      {(dictionaries?.[category] ?? []).length ? (dictionaries?.[category] ?? []).map((item) => (
        <Label key={item.id} className="flex items-center gap-2 font-normal">
          <Checkbox
            checked={selected.includes(item.id)}
            onCheckedChange={(checked) => onChange(checked ? [...selected, item.id] : selected.filter((id) => id !== item.id))}
          />
          {item.label}
        </Label>
      )) : <span className="text-sm text-muted-foreground">Добавьте значения в справочнике</span>}
    </div>
  );
}

export function ObjectForm({ objectId }: { objectId?: string }) {
  const router = useRouter();
  const [form, setForm] = useState<CatalogObjectInput>(EMPTY);
  const [dictionaries, setDictionaries] = useState<DictionaryMap | null>(null);
  const [consumerDirectory, setConsumerDirectory] = useState<ConsumerDirectoryValue[]>([]);
  const [catalogObjects, setCatalogObjects] = useState<CatalogObjectRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [piiDiagnostic, setPiiDiagnostic] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      getDictionaries(),
      getConsumers(true),
      getCatalogObjects(),
      objectId ? getCatalogObject(objectId) : Promise.resolve(null),
    ])
      .then(([dictionaryData, consumers, objects, object]) => {
        for (const category of ["row_count_bucket", "row_count_period", "tech_user"] as const) {
          const selected = object?.dictionaries[category];
          if (selected && !dictionaryData[category].some((item) => item.id === selected.id)) {
            dictionaryData[category].push(selected);
          }
        }
        for (const column of object?.columns ?? []) {
          const selected = column.column_type;
          if (selected && !dictionaryData.column_type.some((item) => item.id === selected.id)) {
            dictionaryData.column_type.push(selected);
          }
        }
        setDictionaries(dictionaryData);
        setConsumerDirectory(consumers);
        setCatalogObjects(objects);
        if (object) {
          setForm({
            ...object,
            row_count_period_id: object.row_count_period_id ?? null,
            tech_user_id: object.tech_user_id ?? null,
            contains_confidential_data: object.contains_confidential_data ?? false,
            contains_pii: object.contains_pii || object.columns.some((column) => column.contains_pii),
          });
        }
      })
      .catch((reason) => setError(reason instanceof Error ? reason.message : "Ошибка загрузки"))
      .finally(() => setLoading(false));
  }, [objectId]);

  const technicalNameValid = /^[a-z][a-z0-9_]*$/.test(form.technical_name.trim());
  const indicatorType = dictionaries?.column_type.find(type => type.code === "KI");
  const canSave = technicalNameValid && form.columns.every(column =>
    !indicatorType || column.column_type_id !== indicatorType.id || column.key_indicator_name?.trim());

  function update<K extends keyof CatalogObjectInput>(key: K, value: CatalogObjectInput[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function updateColumn(index: number, patch: Partial<CatalogColumnInput>) {
    setForm((current) => {
      const columns = current.columns.map((column, i) => i === index ? { ...column, ...patch } : column);
      const containsColumnPii = columns.some((column) => column.contains_pii);
      if (!containsColumnPii) setPiiDiagnostic(null);
      return {
        ...current,
        columns,
        contains_pii: patch.contains_pii === undefined ? current.contains_pii : containsColumnPii,
      };
    });
  }

  function removeColumn(index: number) {
    setForm((current) => {
      const removedColumnHadPii = current.columns[index]?.contains_pii === true;
      const columns = current.columns.filter((_, i) => i !== index);
      const containsColumnPii = columns.some((column) => column.contains_pii);
      if (!containsColumnPii) setPiiDiagnostic(null);
      return {
        ...current,
        columns,
        contains_pii: removedColumnHadPii ? containsColumnPii : current.contains_pii,
      };
    });
  }

  function updateObjectPii(checked: boolean) {
    if (!checked && form.columns.some((column) => column.contains_pii)) {
      setPiiDiagnostic("Нельзя снять признак: PII отмечен хотя бы у одной колонки.");
      return;
    }
    setPiiDiagnostic(null);
    update("contains_pii", checked);
  }

  function addColumn() {
    update("columns", [...form.columns, { ...EMPTY_COLUMN, tests: [] }]);
  }

  async function submit() {
    setSaving(true);
    setError(null);
    try {
      const saved = await saveCatalogObject(form, objectId);
      router.push(`/?saved=${encodeURIComponent(saved.id)}`);
      router.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Не удалось сохранить объект");
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <div className="mx-auto max-w-6xl p-6 text-sm text-muted-foreground">Загрузка формы…</div>;

  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-6">
        <AppHeader />
        <div>
          <h1 className="text-2xl font-semibold">{objectId ? "Редактирование объекта" : "Новый объект каталога"}</h1>
          <p className="mt-1 text-sm text-muted-foreground">Сохранённые метаданные сразу появятся в каталоге и YAML preview.</p>
        </div>
        {error ? <Alert variant="destructive"><AlertTitle>Ошибка</AlertTitle><AlertDescription>{error}</AlertDescription></Alert> : null}

        <Card>
          <CardHeader><CardTitle>Общая информация</CardTitle><CardDescription>Обязательно только техническое имя dbt. Если название не заполнено, при сохранении будет использовано техническое имя.</CardDescription></CardHeader>
          <CardContent className="grid gap-4">
            <div className="space-y-2"><Label htmlFor="name">Название</Label><Input id="name" value={form.name} onChange={(e) => update("name", e.target.value)} /></div>
            <div className="space-y-2">
              <Label htmlFor="technical_name">Техническое имя dbt *</Label>
              <Input
                id="technical_name"
                value={form.technical_name}
                onChange={(e) => update("technical_name", e.target.value)}
                placeholder="например, testovaya_vitrina"
                aria-invalid={form.technical_name.length > 0 && !technicalNameValid}
              />
              <p className="text-xs text-muted-foreground">Только латинские строчные буквы, цифры и подчёркивания; первый символ — буква.</p>
            </div>
            <div className="space-y-2 md:col-span-2"><Label htmlFor="description">Описание витрины</Label><Textarea id="description" value={form.description} onChange={(e) => update("description", e.target.value)} /></div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Классификация и ответственность</CardTitle></CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            <RowArrivalFields
              dictionaries={dictionaries}
              bucketId={form.row_count_bucket_id}
              periodId={form.row_count_period_id ?? null}
              onBucketChange={(value) => update("row_count_bucket_id", value)}
              onPeriodChange={(value) => update("row_count_period_id", value)}
            />
            {([
              ["steward_id", "steward", "Стьюард данных"],
              ["owner_id", "owner", "Владелец"],
              ["tech_user_id", "tech_user", "Учетная запись airflow (tech_user)"],
              ["layer_id", "layer", "Слой"],
              ["environment_id", "environment", "Среда"],
              ["department_id", "department", "Технологический стек"],
              ["domain_id", "domain", "Домен"],
              ["status_id", "status", "Статус"],
            ] as const).map(([key, category, label]) => (
              <div key={key} className="space-y-2"><Label>{label}</Label><DictionarySelect dictionaries={dictionaries} category={category} value={form[key] ?? null} onChange={(value) => update(key, value)} placeholder={label} /></div>
            ))}
            <div className="space-y-2 self-end md:col-span-2 lg:col-span-3">
              <div className="flex flex-wrap gap-4">
                <Label className="flex items-center gap-2 rounded-lg border border-border p-3 font-normal">
                  <Checkbox checked={form.contains_pii} onCheckedChange={(checked) => updateObjectPii(checked === true)} aria-describedby={piiDiagnostic ? "pii-diagnostic" : undefined} />
                  Содержит PII
                </Label>
                <Label className="flex items-center gap-2 rounded-lg border border-border p-3 font-normal">
                  <Checkbox checked={form.contains_confidential_data} onCheckedChange={(checked) => update("contains_confidential_data", checked === true)} />
                  Конфиденциальные данные
                </Label>
              </div>
              {piiDiagnostic ? <p id="pii-diagnostic" role="alert" className="text-sm text-destructive">{piiDiagnostic}</p> : null}
            </div>
            <div className="grid gap-4 md:col-span-2 md:grid-cols-2 lg:col-span-3">
              <div className="space-y-2"><Label>Справочные сущности</Label><DictionaryChecks dictionaries={dictionaries} category="entity" selected={form.entity_ids} onChange={(ids) => update("entity_ids", ids)} /></div>
              <div className="space-y-2"><Label>Бизнес-процессы</Label><DictionaryChecks dictionaries={dictionaries} category="process" selected={form.process_ids} onChange={(ids) => update("process_ids", ids)} /></div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Тесты модели</CardTitle><CardDescription>Проверки dbt-utils, применяемые ко всей модели.</CardDescription></CardHeader>
          <CardContent>
            <ModelTestsEditor tests={form.model_tests} columns={form.columns} models={catalogObjects} onChange={(tests) => update("model_tests", tests)} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between"><div><CardTitle>Колонки</CardTitle><CardDescription>Описание, тип данных, PII и стандартные dbt-тесты.</CardDescription></div><Button type="button" onClick={addColumn}><Plus />Колонка</Button></CardHeader>
          <CardContent className="space-y-4">
            {form.columns.length === 0 ? <p className="text-sm text-muted-foreground">Колонки пока не добавлены.</p> : null}
            {form.columns.map((column, index) => (
              <Card key={column.id ?? index} className="shadow-none">
                <CardHeader className="flex-row items-center justify-between py-3"><CardTitle className="text-base">Колонка {index + 1}</CardTitle><Button variant="ghost" size="icon-sm" onClick={() => removeColumn(index)}><Trash2 /><span className="sr-only">Удалить</span></Button></CardHeader>
                <CardContent className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2"><Label>Название</Label><Input value={column.name} onChange={(e) => updateColumn(index, { name: e.target.value })} /></div>
                  <div className="space-y-2"><Label>Тип колонки</Label><DictionarySelect dictionaries={dictionaries} category="column_type" value={column.column_type_id ?? null} onChange={(value) => updateColumn(index, { column_type_id: value, key_indicator_name: value === indicatorType?.id ? column.key_indicator_name : null })} placeholder="Тип колонки" /></div>
                  {indicatorType && column.column_type_id === indicatorType.id && (
                    <div className="space-y-2">
                      <Label htmlFor={`indicator-${index}`}>Название ключевого показателя *</Label>
                      <Input id={`indicator-${index}`} required value={column.key_indicator_name ?? ""}
                        onChange={(e) => updateColumn(index, { key_indicator_name: e.target.value })} />
                    </div>
                  )}
                  <div className="space-y-2"><Label>Тип данных</Label><DictionarySelect dictionaries={dictionaries} category="data_type" value={column.data_type_id} onChange={(value) => updateColumn(index, { data_type_id: value })} placeholder="Тип данных" /></div>
                  <div className="space-y-2 md:col-span-2"><Label>Описание поля</Label><Textarea value={column.description} onChange={(e) => updateColumn(index, { description: e.target.value })} /></div>
                  <Label className="flex items-center gap-2 font-normal"><Checkbox checked={column.nullable} onCheckedChange={(checked) => updateColumn(index, { nullable: checked === true })} />Nullable</Label>
                  <Label className="flex items-center gap-2 font-normal"><Checkbox checked={column.contains_pii} onCheckedChange={(checked) => updateColumn(index, { contains_pii: checked === true })} />PII</Label>
                  <Separator className="md:col-span-2" />
                  <div className="md:col-span-2"><ColumnTestsEditor column={column} models={catalogObjects} onChange={(tests) => updateColumn(index, { tests })} /></div>
                </CardContent>
              </Card>
            ))}
            {form.columns.length > 0 ? (
              <div className="flex justify-end">
                <Button type="button" onClick={addColumn}><Plus />Колонка</Button>
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between"><div><CardTitle>Потребители</CardTitle><CardDescription>Сначала выберите тип, затем потребителя из централизованного справочника.</CardDescription></div><Button type="button" variant="outline" onClick={() => update("consumers", [...form.consumers, { consumer_id: "", name: "", type_id: dictionaries?.consumer_type.find((type) => type.is_active)?.id ?? "" }])}><Plus />Потребитель</Button></CardHeader>
          <CardContent className="space-y-3">
            {form.consumers.map((consumer, index) => (
              <ConsumerSelect
                key={consumer.consumer_id || `new-${index}`}
                value={consumer}
                consumers={consumerDirectory}
                consumerTypes={dictionaries?.consumer_type ?? []}
                unavailableIds={form.consumers.map((item) => item.consumer_id).filter(Boolean)}
                onChange={(next) => update("consumers", form.consumers.map((item, itemIndex) => itemIndex === index ? next : item))}
                onRemove={() => update("consumers", form.consumers.filter((_, itemIndex) => itemIndex !== index))}
              />
            ))}
            {form.consumers.length === 0 ? <p className="text-sm text-muted-foreground">Потребители пока не прикреплены.</p> : null}
          </CardContent>
        </Card>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
          {objectId ? (
            <DeleteObjectDialog
              objectId={objectId}
              objectName={form.name}
              onDeleted={() => {
                router.push("/");
                router.refresh();
              }}
            />
          ) : null}
          <div className="flex gap-2 sm:ml-auto">
            <Button asChild variant="outline"><Link href="/">Отмена</Link></Button>
            <Button disabled={!canSave || saving} onClick={submit}><Save />{saving ? "Сохранение…" : "Сохранить"}</Button>
          </div>
        </div>
      </div>
    </main>
  );
}
