"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { FieldMapping, MappingRow } from "@/lib/catalog/field-mapping";
import type { DictionaryMap } from "@/lib/catalog/editor-client";
import { useProfile } from "./profile";
import { postSql, selectClass } from "./sql-connectors";

type Props = {
  objectId: string; initialSchema: string; initialTable: string; types: DictionaryMap["data_type"];
  onTransfer: (rows: MappingRow[]) => void;
};

export function ObjectFieldMapping({ objectId, initialSchema, initialTable, types, onTransfer }: Props) {
  const { basePath } = useProfile();
  const url = basePath + "/catalog-api/objects/" + encodeURIComponent(objectId) + "/field-mapping";
  const [connectors, setConnectors] = useState<{id: string; name: string}[]>([]);
  const [connector, setConnector] = useState("");
  const [schema, setSchema] = useState(initialSchema);
  const [table, setTable] = useState(initialTable);
  const [draft, setDraft] = useState<FieldMapping | null>(null);
  const [version, setVersion] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    let current = true;
    setError("");
    postSql(url, { action: "open" }).then(data => {
      if (!current) return;
      setConnectors(data.connectors);
      setDraft(data.mapping);
      setVersion(data.version);
      if (data.mapping) {
        setSchema(data.mapping.schema);
        setTable(data.mapping.table);
      }
      setReady(true);
    }).catch(reason => { if (current) setError(reason.message); });
    return () => { current = false; };
  }, [url, attempt]);

  function change(next: FieldMapping | null) {
    setDraft(next);
    setDirty(true);
    setMessage("");
    setError("");
  }
  async function run(action: () => Promise<void> | void) {
    setBusy(true);
    setError("");
    setMessage("");
    try { await action(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Ошибка маппинга."); }
    finally { setBusy(false); }
  }
  async function fetchFields() {
    if (draft && (dirty || draft.rows.length) && !window.confirm("Заново загрузить список полей из Oracle? Для того же источника выбранные типы сохранятся.")) return;
    const next: FieldMapping = await postSql(url, { action: "fetch", connector, schema, table });
    if (draft?.source === next.source) {
      const targets = new Map(draft.rows.map(row => [row.name, row.target]));
      next.rows.forEach(row => { row.target = targets.get(row.name) ?? null; });
    }
    change(next);
    setSchema(next.schema);
    setTable(next.table);
  }
  const activeTypes = types.filter(type => type.is_active);
  const validTypes = new Set(activeTypes.map(type => type.id));
  const canTransfer = !!draft?.rows.length && draft.rows.every(row => row.target && validTypes.has(row.target));

  return <section className="space-y-4">
    {error && <p role="alert" className="text-destructive">{error}</p>}
    {!ready && (error ? <Button variant="outline" onClick={() => setAttempt(attempt + 1)}>Повторить загрузку</Button> : <p>Загрузка маппинга…</p>)}
    {ready && <fieldset disabled={busy} className="min-w-0 space-y-4">
      <form className="grid items-end gap-3 md:grid-cols-4" onSubmit={event => { event.preventDefault(); void run(fetchFields); }}>
        <label className="grid gap-1">Коннектор Oracle<select className={selectClass} value={connector} onChange={e => setConnector(e.target.value)}>
          <option value="">Выберите коннектор</option>
          {connectors.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select></label>
        <label>Схема Oracle<Input value={schema} required maxLength={130} onChange={e => setSchema(e.target.value)} /></label>
        <label>Таблица или представление<Input value={table} required maxLength={130} onChange={e => setTable(e.target.value)} /></label>
        <Button type="submit" disabled={!connector}>Получить поля</Button>
      </form>
      {!connectors.length && <Link className="underline" href="/profile/connectors">Добавить коннектор в профиле</Link>}
      {draft && <div className="overflow-x-auto rounded-md border">
        <table className="w-full text-left text-sm">
          <caption className="p-2 text-left font-medium">{draft.schema}.{draft.table}</caption>
          <thead><tr>{["Поле Oracle", "Тип Oracle", "Комментарий", "Целевой тип данных", ""].map(label => <th className="px-3 py-2" key={label}>{label}</th>)}</tr></thead>
          <tbody>{draft.rows.map((row, index) => <tr key={row.name} className="border-t">
            <td className="p-3">{row.name}</td><td className="p-3">{row.oracleType}</td><td className="p-3">{row.comment || "—"}</td>
            <td className="p-3"><select className={selectClass} aria-label={`Целевой тип для ${row.name}`} value={row.target ?? ""}
              onChange={event => change({ ...draft, rows: draft.rows.map((item, i) => i === index ? { ...item, target: event.target.value || null } : item) })}>
              <option value="">Выберите тип</option>
              {row.target && !validTypes.has(row.target) && <option disabled value={row.target}>Тип недоступен</option>}
              {activeTypes.map(type => <option key={type.id} value={type.id}>{type.label}</option>)}
            </select></td>
            <td><Button type="button" variant="ghost" size="icon" aria-label={`Удалить поле ${row.name}`}
              onClick={() => change({ ...draft, rows: draft.rows.filter((_, i) => i !== index) })}><Trash2 /></Button></td>
          </tr>)}</tbody>
        </table>
      </div>}
      <div className="flex flex-wrap gap-2">
        <Button disabled={!dirty} onClick={() => run(async () => {
          const result = await postSql(url, { action: "save", version, mapping: draft });
          setVersion(result.version);
          setDirty(false);
          setMessage("Маппинг сохранён.");
        })}>Сохранить</Button>
        <Button variant="outline" onClick={() => {
          change(null); setConnector(""); setSchema(""); setTable("");
        }}>Очистить форму</Button>
        <Button variant="outline" disabled={!canTransfer} onClick={() => run(() => { if (draft) onTransfer(draft.rows); })}>Перенести в модель dbt</Button>
      </div>
      {busy && <p role="status">Выполняется запрос…</p>}
      {message && <p role="status">{message}</p>}
    </fieldset>}
  </section>;
}
