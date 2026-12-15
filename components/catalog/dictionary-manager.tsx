"use client";

import { useEffect, useState } from "react";
import { isLocalAdmin } from "@/lib/auth/local-admin";
import type { DirectoryKey, DirectoryModes } from "@/lib/catalog/dictionary-modes";
import { useProfile } from "./profile";
import { Plus } from "lucide-react";
import { AppHeader } from "@/components/catalog/app-header";
import { ConsumerManager } from "@/components/catalog/consumer-manager";
import { SystemLinksManager } from "@/components/catalog/system-links-manager";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  DICTIONARY_CATEGORIES,
  DICTIONARY_LABELS,
  OWNER_TYPES, REVIEW_ROLES, isStatus, type ReviewRole,
  dictionaryHasEmail,
} from "@/lib/catalog/editor-types";
import {
  addDictionaryValue,
  getDictionaries,
  getDirectoryModes,
  patchDictionaryValue,
  type DictionaryMap,
} from "@/lib/catalog/editor-client";

type StatusSettings = { review_roles?: ReviewRole[]; is_final?: boolean };

function ReviewSettings({ roles, final, change, disabled }: {
  roles: ReviewRole[]; final: boolean; change: (settings: StatusSettings) => void; disabled: boolean;
}) {
  return <fieldset disabled={disabled} className="space-y-1 text-sm">
    <legend>Настройки ревью</legend>
    <label className="flex items-center gap-2">
      <input type="checkbox" className="accent-primary" checked={final} onChange={event => change({ is_final: event.target.checked })} />
      Финишный статус
    </label>
    <span>Кто проводит ревью</span>
    {(Object.keys(REVIEW_ROLES) as ReviewRole[]).map(role =>
      <label key={role} className="flex items-center gap-2">
        <input type="checkbox" className="accent-primary" disabled={final} checked={roles.includes(role)} onChange={event =>
          change({ review_roles: event.target.checked ? [...roles, role] : roles.filter(item => item !== role) })} />
        {REVIEW_ROLES[role]}
      </label>)}
  </fieldset>;
}

function ColorField({ value, change }: { value: string | null; change: (color: string | null) => void }) {
  return <div className="flex items-center gap-2">
    <label className="flex items-center gap-2 text-sm">Цвет
      <Input className="w-12" type="color" value={value ?? "#808080"} onChange={event => change(event.target.value)} />
    </label>
    {value ? <Button type="button" size="sm" variant="ghost" onClick={() => change(null)}>Очистить</Button>
      : <span className="text-xs text-muted-foreground">Не задан</span>}
  </div>;
}

export function DictionaryManager() {
  const [section, setSection] = useState<DirectoryKey>("steward");
  const { user } = useProfile();
  const [modes, setModes] = useState<DirectoryModes | null>(null);
  const readOnly = !isLocalAdmin(user) && (!modes || !!modes[section]);
  const [data, setData] = useState<DictionaryMap | null>(null);
  const [reviewSettings, setReviewSettings] = useState<StatusSettings>({});
  const [databaseName, setDatabaseName] = useState("");
  const [color, setColor] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [assignment, setAssignment] = useState("");
  const [code, setCode] = useState("");
  const [label, setLabel] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const category = section === "consumers" || section === "links" ? null : section;

  const hasEmail = dictionaryHasEmail(category);

  const ownerRequired = category === "source_system";
  const assignmentLabel = category === "layer" ? "Форма регистрации" : "Владелец системы";
  const assignments = category === "layer"
    ? [{ id: "datamart", label: "Витрина данных" }, { id: "raw", label: "Сырые данные" }]
    : data?.owner.filter(owner => owner.owner_type === "system") ?? [];
  function assignmentFields(value: string) {
    if (category === "owner") return { owner_type: value === "system" ? "system" : "object" } as const;
    if (category === "source_system") return { owner_id: value || null };
    if (category === "layer") return { registration_form: value === "raw" || value === "datamart" ? value : null } as const;
    return {};
  }
  function assignmentSelect(value: string, change: (value: string) => void) {
    if (category === "owner") return <label className="grid gap-1 text-sm">Тип владельца
      <select className="rounded-md border bg-background p-2" value={value || "object"} onChange={event => change(event.target.value)}>
        {Object.entries(OWNER_TYPES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
    </label>;
    if (category !== "source_system" && category !== "layer") return null;
    return <label className="grid gap-1 text-sm">{assignmentLabel}{ownerRequired && " *"}
      <select className="rounded-md border bg-background p-2" required={ownerRequired} value={value} onChange={event => change(event.target.value)}>
        <option value="" disabled={ownerRequired}>{ownerRequired ? "Выберите владельца системы" : "Не назначено"}</option>
        {assignments.map(option => <option key={option.id} value={option.id} disabled={"is_active" in option && !option.is_active && option.id !== value}>{option.label}</option>)}
      </select>
    </label>;
  }

  function reload() {
    return getDictionaries(true).then(setData);
  }

  useEffect(() => {
    function refreshModes() {
      getDirectoryModes().then(setModes).catch(reason => { setModes(null); setError(reason.message); });
    }
    refreshModes();
    window.addEventListener("focus", refreshModes);
    reload().catch((reason) => setError(reason instanceof Error ? reason.message : "Ошибка загрузки"));
    return () => window.removeEventListener("focus", refreshModes);
  }, []);

  async function saveField(id: string, patch: Parameters<typeof patchDictionaryValue>[1]) {
    try {
      await patchDictionaryValue(id, patch);
      await reload();
      setError(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Ошибка сохранения");
      setModes(await getDirectoryModes().catch(() => null));
    }
  }

  async function add() {
    if (!category) return;
    setSaving(true);
    setError(null);
    try {
      await addDictionaryValue({ category, code, label, ...assignmentFields(assignment), ...(category === "column_type" ? { color } : {}), ...(category === "department" ? { database_name: databaseName } : {}), ...(isStatus(category) ? reviewSettings : {}), ...(hasEmail ? { email } : {}) });
      setReviewSettings({});
      setDatabaseName("");
      setColor(null);
      setEmail("");
      setAssignment("");
      setCode("");
      setLabel("");
      await reload();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Не удалось добавить значение");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-5xl space-y-6 p-4 md:p-6">
        <AppHeader />
        <div><h1 className="text-2xl font-semibold">Справочники</h1><p className="mt-1 text-sm text-muted-foreground">Значения используются в формах создания и фильтрах каталога.</p></div>
        {error ? <Alert variant="destructive"><AlertTitle>Ошибка</AlertTitle><AlertDescription>{error}</AlertDescription></Alert> : null}
        <Card>
          <CardHeader><CardTitle>Тип справочника</CardTitle></CardHeader>
          <CardContent>
            <Select
              value={section}
              onValueChange={(value) => {
                setSection(value as DirectoryKey);
                setReviewSettings({});
                setDatabaseName("");
                setColor(null);
                setEmail("");
                setAssignment("");
                setCode("");
                setLabel("");
                setError(null);
              }}
            >
              <SelectTrigger className="w-full md:w-96"><SelectValue /></SelectTrigger>
              <SelectContent className="[&_.lucide-check]:text-primary!">
                {DICTIONARY_CATEGORIES.map((key) => <SelectItem key={key} value={key}>{DICTIONARY_LABELS[key]}</SelectItem>)}
                <SelectItem value="consumers">Потребители</SelectItem>
                <SelectItem value="links">Ссылки</SelectItem>
              </SelectContent>
            </Select>
          </CardContent>
        </Card>
        {modes?.[section] && <p role="status" className="text-sm font-medium">Справочник заморожен</p>}
        <fieldset disabled={readOnly} aria-label="Значения справочника" className="min-w-0 space-y-6">
        {category ? (
          <>
            <Card>
              <CardHeader><CardTitle>Новое значение</CardTitle><CardDescription>Code используется в API и будущем dbt YAML, label отображается пользователям.</CardDescription></CardHeader>
              <CardContent className="grid gap-3 md:grid-cols-[1fr_1fr_auto] md:items-end">
                <div className="space-y-2"><Label htmlFor="code">Code</Label><Input id="code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="customer_domain" /></div>
                <div className="space-y-2"><Label htmlFor="label">Название</Label><Input id="label" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Клиенты" /></div>
                {category === "department" && <label className="grid gap-2 text-sm">Наименование БД
                  <Input value={databaseName} placeholder="Сервис Oracle, например DWH_PROD" onChange={event => setDatabaseName(event.target.value)} />
                </label>}
                {category === "column_type" && <ColorField value={color} change={setColor} />}
                {hasEmail && <div className="space-y-2"><Label htmlFor="email">Электронная почта</Label><Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>}
                {isStatus(category) && <ReviewSettings roles={reviewSettings.review_roles ?? []} final={!!reviewSettings.is_final}
                  change={patch => setReviewSettings(current => ({ ...current, ...patch }))} disabled={saving} />}
                {assignmentSelect(assignment, setAssignment)}
                <Button disabled={(ownerRequired && !assignment) || (hasEmail && !email.trim()) || !code.trim() || !label.trim() || saving} onClick={add}><Plus />Добавить</Button>
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle>{DICTIONARY_LABELS[category]}</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                {(data?.[category] ?? []).map((item) => (
                  <div key={item.id} className="grid gap-3 rounded-lg border border-border p-3 md:grid-cols-[1fr_1fr_auto] md:items-center">
                    <div><div className="font-medium">{item.label}</div><div className="text-xs text-muted-foreground">{item.code}{item.is_system ? " · системное" : ""}</div></div>
                    <Input disabled={ownerRequired && !item.owner_id} defaultValue={item.label} onBlur={async (e) => { if (e.target.value.trim() !== item.label) { await saveField(item.id, { label: e.target.value }); } }} />
                    {category === "department" && <label className="grid gap-2 text-sm">Наименование БД
                      <Input key={item.database_name ?? ""} defaultValue={item.database_name ?? ""} placeholder="Сервис Oracle, например DWH_PROD"
                        onBlur={event => {
                          const value = event.target.value.trim() || null;
                          if (value !== item.database_name) void saveField(item.id, { database_name: value });
                        }} />
                    </label>}
                    {category === "column_type" && <ColorField value={item.color ?? null} change={color => void saveField(item.id, { color })} />}
                    {assignmentSelect(item.owner_type ?? item.registration_form ?? item.owner_id ?? "", async value => {
                      try {
                        await patchDictionaryValue(item.id, assignmentFields(value));
                        await reload();
                        setError(null);
                      } catch (reason) {
                        setError(reason instanceof Error ? reason.message : "Ошибка сохранения");
                      }
                    })}
                    {isStatus(category) && <ReviewSettings final={!!item.is_final} roles={item.review_roles ?? []} disabled={saving} change={async next => {
                      setSaving(true);
                      try {
                        await patchDictionaryValue(item.id, next);
                        window.dispatchEvent(new Event("reviews-changed"));
                        await reload();
                        setError(null);
                      } catch (reason) {
                        setError(reason instanceof Error ? reason.message : "Ошибка сохранения");
                      } finally {
                        setSaving(false);
                      }
                    }} />}
                    {hasEmail && (
                      <Input type="email" required aria-label={`Электронная почта — ${item.label}`} placeholder="Электронная почта"
                        defaultValue={item.email ?? ""} onBlur={async (event) => {
                          const value = event.currentTarget.value.trim();
                          if (value === item.email) return;
                          try {
                            await patchDictionaryValue(item.id, { email: value });
                            setError(null);
                            await reload();
                          } catch (reason) {
                            setError(reason instanceof Error ? reason.message : "Не удалось сохранить почту");
                          }
                        }} />
                    )}
                    <div className="flex items-center gap-2"><Label htmlFor={`active-${item.id}`} className="font-normal">Активно</Label><Switch id={`active-${item.id}`} disabled={ownerRequired && !item.owner_id} checked={item.is_active} onCheckedChange={async (checked) => { await saveField(item.id, { is_active: checked }); }} /></div>
                  </div>
                ))}
                {(data?.[category] ?? []).length === 0 ? <p className="text-sm text-muted-foreground">Нет значений.</p> : null}
              </CardContent>
            </Card>
          </>
        ) : section === "links" ? <SystemLinksManager /> : <ConsumerManager readOnly={readOnly} />}
        </fieldset>
      </div>
    </main>
  );
}
