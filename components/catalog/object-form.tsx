"use client";

import { FavoriteButton } from "./favorites";

import { ObjectAuditText } from "./object-audit-text";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, Save, Trash2 } from "lucide-react";
import { EMPTY, EMPTY_COLUMN } from "@/lib/catalog/object-defaults";
import { YamlImport } from "./yaml-import";
import { ObjectAdditionalPanel } from "./object-additional-panel";
import { ObjectFaqPanel } from "./object-faq-panel";
import { ObjectFieldMapping } from "./object-field-mapping";
import { mergeMapping } from "@/lib/catalog/field-mapping";
import { ObjectSql } from "./object-sql";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AppHeader } from "@/components/catalog/app-header";
import { ColumnTestsEditor } from "@/components/catalog/column-tests-editor";
import { ModelTestsEditor } from "@/components/catalog/model-tests-editor";
import { RowArrivalFields } from "@/components/catalog/row-arrival-fields";
import { ConsumerSelect } from "@/components/catalog/consumer-select";
import { CopyObjectDialog } from "./copy-object-dialog";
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
import { TimezoneField } from "./reference-timezones";
import type { ReferenceTimezones } from "@/lib/catalog/reference-timezones";
import type { ObjectReference } from "@/lib/catalog/reference";
import type {
  CatalogColumnInput,
  CatalogObjectInput,
  CatalogObjectRecord,
  ObjectAudit,
  ConsumerDirectoryValue,
  DictionaryCategory,
} from "@/lib/catalog/editor-types";
import {
  getCatalogObject,
  getCatalogObjects,
  getConsumers,
  getDictionaries,
  getReferenceTimezones,
  saveCatalogObject,
  type DictionaryMap,
} from "@/lib/catalog/editor-client";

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
        {(dictionaries?.[category] ?? []).filter(item => category !== "owner" || item.owner_type === "object").map((item) => (
          <SelectItem key={item.id} value={item.id} disabled={!item.is_active && item.id !== value}>{category === "column_type" ? `${item.code} — ${item.label}` : item.label}{!item.is_active ? " (неактивно)" : ""}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function ReferenceFields({ value, dictionaries, defaults, onChange }: {
  defaults: ReferenceTimezones; value: ObjectReference; dictionaries: DictionaryMap; onChange: (value: ObjectReference) => void;
}) {
  const stack = dictionaries.department.find(item => item.id === value.department_id);
  function select(key: keyof ObjectReference, category: DictionaryCategory, label: string) {
    return <div className="space-y-2"><Label>{label}</Label>
      <DictionarySelect dictionaries={dictionaries} category={category} value={value[key] ?? null}
        placeholder={label} onChange={id => onChange({ ...value, [key]: id ?? undefined })} />
    </div>;
  }
  function changeField(key: keyof ObjectReference, text: string) {
    const next = { ...value, [key]: text };
    const zone = key === "schedule" ? "schedule_timezone" : key === "ready_time" ? "ready_timezone" : undefined;
    if (zone) {
      if (text) next[zone] ??= defaults[zone];
      else delete next[zone];
    }
    onChange(next);
  }
  function field(key: keyof ObjectReference, label: string, hint: string, type = "text") {
    return <div className="space-y-2"><Label htmlFor={`reference-${key}`}>{label}</Label>
      <Input id={`reference-${key}`} type={type} aria-describedby={`hint-${key}`} value={value[key] ?? ""}
        onChange={event => changeField(key, event.target.value)} />
      <p id={`hint-${key}`} className="text-sm text-muted-foreground">{hint}</p>
    </div>;
  }
  return <Card><CardHeader><CardTitle>Объект для миграции</CardTitle></CardHeader>
    <CardContent className="grid gap-5 md:grid-cols-2">
      <div className="space-y-2">{select("department_id", "department", "Технологический стек")}
        {stack && <p className="text-sm text-muted-foreground">{stack.database_name ? `БД · ${stack.database_name}` : "БД не указана"}</p>}
      </div>
      {field("object_name", "Наименование объекта в БД", "Укажите схему и имя таблицы или представления, например SALES.ORDERS.")}
      {select("load_mode_id", "load_mode", "Режим загрузки")}
      {field("partition_by", "Партицирование", "Например, months(create_date) группирует данные по месяцу создания.")}
      <div className="grid items-start gap-3 md:col-span-2 md:grid-cols-2 md:gap-5">
        {field("schedule", "Периодичность загрузки", "Cron из пяти полей. Например, 0 6 * * * — ежедневно в 06:00 в выбранном поясе.")}
        <TimezoneField label="Часовой пояс загрузки" value={value.schedule_timezone ?? defaults.schedule_timezone}
          onChange={schedule_timezone => onChange({ ...value, schedule_timezone })} />
      </div>
      <div className="grid items-start gap-3 md:col-span-2 md:grid-cols-2 md:gap-5">
        {field("ready_time", "Время готовности источника", "Укажите местное время в формате ЧЧ:ММ.", "time")}
        <TimezoneField label="Часовой пояс готовности" value={value.ready_timezone ?? defaults.ready_timezone}
          onChange={ready_timezone => onChange({ ...value, ready_timezone })} />
      </div>
      {field("increment_column", "Поле для инкремента", "Колонка для отбора новых или изменённых строк, например UPDATED_AT.")}
      {select("data_type_id", "data_type", "Тип поля инкремента")}
      {field("sort_keys", "Ключи сортировки", "Перечислите колонки через запятую в порядке сортировки, например CUSTOMER_ID, CREATE_DATE.")}
      {field("dedup_keys", "Ключ дедупликации", "Перечислите колонки, по сочетанию которых определяются дубликаты, например ORDER_ID, LINE_ID.")}
    </CardContent></Card>;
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

export function ObjectForm({ objectId, reviewVersion, reviewReturn }: { objectId?: string; reviewVersion?: number; reviewReturn?: string }) {
  const router = useRouter();
  const [tab, setTab] = useState("edit");
  const [mappingOpened, setMappingOpened] = useState(false);
  const [transferMessage, setTransferMessage] = useState("");
  const [importDirty, setImportDirty] = useState(false);
  const [audit, setAudit] = useState<ObjectAudit | null>(null);
  const [form, setForm] = useState<CatalogObjectInput>(EMPTY);
  const [dictionaries, setDictionaries] = useState<DictionaryMap | null>(null);
  const [referenceDefaults, setReferenceDefaults] = useState<ReferenceTimezones | null>(null);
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
      objectId ? getReferenceTimezones() : Promise.resolve(null),
    ])
      .then(([dictionaryData, consumers, objects, object, defaults]) => {
        setReferenceDefaults(defaults);
        for (const category of ["row_count_bucket", "row_count_period", "tech_user", "criticality", "layer", "status", "source_system", "load_mode", "owner"] as const) {
          const selected = object?.dictionaries[category];
          if (selected && !dictionaryData[selected.category].some((item) => item.id === selected.id)) {
            dictionaryData[selected.category].push(selected);
          }
        }
        for (const selected of object?.reference_values ?? []) {
          const values = dictionaryData[selected.category];
          if (!values.some(item => item.id === selected.id)) values.push(selected);
        }
        for (const column of object?.columns ?? []) {
          const selected = column.column_type;
          if (selected && !dictionaryData.column_type.some((item) => item.id === selected.id)) {
            dictionaryData.column_type.push(selected);
          }
        }
        setDictionaries(dictionaryData);
        setConsumerDirectory(consumers);
        setCatalogObjects(objects.filter(item => !item.source_name));
        if (object) {
          const { created_at, updated_at, created_by, updated_by, ...editable } = object;
          setAudit({ created_at, updated_at, created_by, updated_by });
          setForm({
            ...editable,
            row_count_period_id: object.row_count_period_id ?? null,
            criticality_id: object.criticality_id ?? null,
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
  const layer = dictionaries?.layer.find(item => item.id === form.layer_id);
  const raw = layer?.registration_form === "raw";
  const sourceSystem = dictionaries?.source_system.find(item => item.id === form.source_system_id);
  const systemOwner = dictionaries?.owner.find(item => item.id === sourceSystem?.owner_id);
  const canSave = (!raw || (sourceSystem && form.source_name?.trim() && form.source_schema?.trim())) && technicalNameValid && form.columns.every(column =>
    !indicatorType || column.column_type_id !== indicatorType.id || column.key_indicator_name?.trim());

  function changeLayer(id: string) {
    const nextRaw = dictionaries?.layer.find(item => item.id === id)?.registration_form === "raw";
    if (nextRaw === raw) return update("layer_id", id);
    const fields = raw
      ? [[form.source_system_id, "Система-источник"], [form.source_name, "Имя dbt source"],
         [form.source_schema, "Физическая схема"], [form.source_object, "Объект в источнике"], [form.load_mode, "Режим загрузки"]]
      : [[form.domain_id, "Домен"], [form.owner_id, "Владелец"],
         [indicatorType && form.columns.some(col => col.column_type_id === indicatorType.id), "Ключевые показатели"]];
    if (form.status_id && (objectId || form.layer_id)) fields.push([form.status_id, "Статус"]);
    const losses = fields.filter(([value]) => value).map(([, label]) => label);
    if (losses.length && !window.confirm("При смене слоя будут очищены поля: " + losses.join(", ") + ". Продолжить?")) return;
    setForm({ ...form, layer_id: id, status_id: null, domain_id: null, owner_id: null,
      source_system_id: null, source_name: null, source_schema: null, source_object: null, load_mode: null,
      columns: form.columns.map(col => indicatorType && col.column_type_id === indicatorType.id
        ? { ...col, column_type_id: null, key_indicator_name: null } : col) });
  }

  function update<K extends keyof CatalogObjectInput>(key: K, value: CatalogObjectInput[K]) {
    if (key !== "layer_id") setImportDirty(true);
    setForm((current) => ({ ...current, [key]: value }));
  }

  function updateColumn(index: number, patch: Partial<CatalogColumnInput>) {
    setImportDirty(true);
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
    setImportDirty(true);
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
      const saved = await saveCatalogObject(form, objectId, reviewVersion);
      window.dispatchEvent(new Event("reviews-changed"));
      router.push(reviewReturn ?? `/?saved=${encodeURIComponent(saved.id)}`);
      router.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Не удалось сохранить объект");
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <div className="mx-auto max-w-6xl p-6 text-sm text-muted-foreground">Загрузка формы…</div>;

  const saveActions = (
          <div className="flex gap-2 sm:ml-auto">
            <Button asChild variant="outline"><Link href="/">Отмена</Link></Button>
            <Button disabled={!dictionaries || !canSave || saving} onClick={submit}><Save />{saving ? "Сохранение…" : "Сохранить"}</Button>
          </div>
  );
  const fields = <>
        <div className="grid max-w-lg gap-2"><Label htmlFor="registration-layer">Слой</Label>
          <select id="registration-layer" className="rounded-md border bg-background p-2" value={form.layer_id ?? ""} onChange={event => changeLayer(event.target.value)}>
            <option value="" disabled>Выберите слой</option>
            {dictionaries?.layer.filter(item => (item.is_active && item.registration_form) || item.id === form.layer_id)
              .map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
        </div>
        {(form.layer_id || objectId) && dictionaries && <>
        {!objectId && dictionaries && (
          <YamlImport key={form.layer_id} raw={raw}
            dictionaries={dictionaries}
            consumers={consumerDirectory}
            dirty={importDirty}
            disabled={saving}
            onApply={(draft) => {
              setImportDirty(true);
              setForm({ ...draft, layer_id: form.layer_id });
              setPiiDiagnostic(null);
              setError(null);
            }}
          />
        )}


        <Card>
          <CardHeader><CardTitle>{raw ? "Сырые данные" : "Витрина данных"}</CardTitle><CardDescription>Укажите техническое имя dbt. Если название не заполнено, при сохранении будет использовано техническое имя.</CardDescription></CardHeader>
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
            <div className="space-y-2 md:col-span-2"><Label htmlFor="description">{raw ? "Описание данных" : "Описание витрины"}</Label><Textarea id="description" value={form.description} onChange={(e) => update("description", e.target.value)} /></div>
          </CardContent>
        </Card>

        {raw && <Card>
          <CardHeader><CardTitle>Источник и загрузка</CardTitle></CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2">
            <div className="grid gap-2"><Label>Система-источник *</Label>
              <DictionarySelect dictionaries={dictionaries} category="source_system" value={form.source_system_id ?? null} placeholder="Система-источник" onChange={id => {
                setImportDirty(true);
                const system = dictionaries?.source_system.find(item => item.id === id);
                setForm({ ...form, source_system_id: id, source_name: !form.source_name || form.source_name === sourceSystem?.code ? system?.code ?? "" : form.source_name });
              }} />
              <span className="text-sm text-muted-foreground">Владелец системы: {sourceSystem?.owner_label ?? systemOwner?.label ?? "не указан"}</span>
            </div>
            {([["source_object", "Объект в источнике"], ["source_name", "Имя dbt source *"], ["source_schema", "Физическая схема в хранилище *"]] as const).map(([key, label]) =>
              <div className="grid gap-2" key={key}><Label htmlFor={key}>{label}</Label><Input id={key} value={form[key] ?? ""} onChange={e => update(key, e.target.value)} /></div>)}
            <label className="grid gap-2 text-sm">Режим загрузки
              <select className="rounded-md border bg-background p-2" value={form.load_mode ?? ""} onChange={e => update("load_mode", e.target.value || null)}>
                <option value="">Не выбрано</option>
                {dictionaries?.load_mode.map(mode => (
                  <option key={mode.id} value={mode.code} disabled={!mode.is_active && mode.code !== form.load_mode}>
                    {mode.label}{!mode.is_active ? " (неактивно)" : ""}
                  </option>
                ))}
              </select>
            </label>
          </CardContent>
        </Card>}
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
              ["owner_id", "owner", "Владелец объекта"],
              ["criticality_id", "criticality", "Критичность"],
              ["tech_user_id", "tech_user", "Учетная запись airflow (tech_user)"],
              ["environment_id", "environment", "Среда"],
              ["department_id", "department", "Технологический стек"],
              ["domain_id", "domain", "Домен"],
              ["status_id", raw ? "raw_status" : "status", "Статус"],
            ] as const).filter(([key]) => !raw || (key !== "domain_id" && key !== "owner_id")).map(([key, category, label]) => (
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
                  <div className="space-y-2"><Label>Тип колонки</Label><DictionarySelect dictionaries={raw && dictionaries ? { ...dictionaries, column_type: dictionaries.column_type.filter(type => type.code !== "KI") } : dictionaries} category="column_type" value={column.column_type_id ?? null} onChange={(value) => updateColumn(index, { column_type_id: value, key_indicator_name: value === indicatorType?.id ? column.key_indicator_name : null })} placeholder="Тип колонки" /></div>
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
                router.push(reviewReturn ?? "/");
                router.refresh();
              }}
            />
          ) : null}
          {saveActions}
        </div>
        </>}
  </>;

  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-6">
        <AppHeader />
        <div>
          <div className="flex items-start justify-between gap-2"><h1 className="min-w-0 break-words text-2xl font-semibold">{objectId ? "Редактирование объекта" : "Новый объект каталога"}</h1>
            {objectId && <div className="flex flex-wrap items-center justify-end gap-2">
              {audit && <CopyObjectDialog key={objectId} objectId={objectId} />}
              <FavoriteButton id={objectId} />
            </div>}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">Сохранённые метаданные сразу появятся в каталоге и YAML preview.</p>
        </div>
        {error && <Alert variant="destructive"><AlertTitle>Ошибка</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>}
        {objectId && audit && <ObjectAuditText audit={audit} />}
        {objectId ? (
          <Tabs value={tab} onValueChange={value => {
            setTab(value);
            if (value === "mapping") setMappingOpened(true);
          }} className="gap-6">
            <TabsList aria-label="Вид карточки объекта" className="h-auto max-w-full flex-wrap">
              <TabsTrigger value="edit">Редактирование</TabsTrigger>
              <TabsTrigger value="mapping">Маппинг полей</TabsTrigger>
              <TabsTrigger value="reference">Референс</TabsTrigger>
              <TabsTrigger value="sql">SQL</TabsTrigger>
              <TabsTrigger value="faq">FAQ</TabsTrigger>
              <TabsTrigger value="additional">Дополнительно</TabsTrigger>
            </TabsList>
            <TabsContent value="edit" forceMount className="space-y-6 text-base data-[state=inactive]:hidden">
              {transferMessage && <p role="status">{transferMessage}</p>}
              {fields}
            </TabsContent>
            <TabsContent value="mapping" forceMount className="min-w-0 data-[state=inactive]:hidden">
              {mappingOpened && dictionaries && <ObjectFieldMapping key={objectId} objectId={objectId}
                initialSchema={raw ? form.source_schema ?? "" : ""} initialTable={raw ? form.source_object ?? "" : ""}
                types={dictionaries.data_type} onTransfer={rows => {
                  const result = mergeMapping(form.columns, rows);
                  update("columns", result.columns);
                  setTransferMessage(`Добавлено колонок: ${result.added}. Обновлено: ${result.updated}. Сохраните объект, чтобы применить изменения.`);
                  setTab("edit");
                }} />}
            </TabsContent>
            <TabsContent value="reference" className="space-y-6">
              {dictionaries && referenceDefaults && <ReferenceFields defaults={referenceDefaults} dictionaries={dictionaries} value={form.reference ?? {}}
                onChange={reference => update("reference", reference)} />}
              <div className="flex justify-end">{saveActions}</div>
            </TabsContent>
            <TabsContent value="sql"><ObjectSql key={objectId} objectId={objectId} /></TabsContent>
            <TabsContent value="faq">
              <ObjectFaqPanel objectId={objectId} initialAsk={false} />
            </TabsContent>
            <TabsContent value="additional" forceMount className="min-w-0 data-[state=inactive]:hidden">
              <ObjectAdditionalPanel key={objectId} objectId={objectId}
                onSaved={changes => setAudit(current => current && { ...current, ...changes })} />
            </TabsContent>
          </Tabs>
        ) : fields}
      </div>
    </main>
  );
}
