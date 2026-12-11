"use client";

import {useState} from "react";
import {Plus} from "lucide-react";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {useProfile} from "./profile";
import type {Connector, Kind} from "@/lib/object-sql/types";

export const labels = {oracle:"Oracle",clickhouse:"ClickHouse",kyuubi:"Apache Kyuubi (Spark)"};
export const selectClass = "rounded-md border bg-background px-3 py-2 text-sm";

export async function postSql(url:string, body:object) {
  const response = await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
  const value = await response.json();
  if (!response.ok) throw new Error(value.message || "Ошибка запроса.");
  return value;
}

export function SqlConnectors({initial}:{initial:Connector[]}) {
  const {basePath} = useProfile();
  const [items,setItems] = useState(initial);
  const [open,setOpen] = useState(false);
  const [editing,setEditing] = useState<Connector|null>(null);
  const [kind,setKind] = useState<Kind>("oracle");
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const url = basePath + "/catalog-api/profile/connectors";
  function openForm(connector: Connector | null) {
    setEditing(connector);
    setKind(connector?.kind ?? "oracle");
    setError("");
    setOpen(true);
  }
  async function remove(connector: Connector) {
    if (!window.confirm(`Удалить коннектор «${connector.name}»? Сохранённые запросы и результаты останутся доступны.`)) return;
    setBusy(true);
    setError("");
    try {
      setItems(await postSql(url,{action:"delete",id:connector.id}));
    } catch (e) { setError(e instanceof Error ? e.message : "Ошибка удаления."); }
    finally { setBusy(false); }
  }
  return <section id="connectors" className="space-y-3">
    <div className="flex items-center justify-between"><h1 className="text-2xl font-semibold">БД коннекторы</h1>
      <Button size="sm" onClick={() => openForm(null)} disabled={open || busy}><Plus />Добавить коннектор</Button></div>
    {items.length ? <ul className="divide-y rounded-md border">{items.map(c => <li key={c.id} className="p-3">
      <strong>{c.name}</strong> · {labels[c.kind]}<div className="break-all text-sm text-muted-foreground">{c.endpoint} · {c.username} · ********</div>
      <div className="mt-2 flex gap-2">
        <Button size="sm" variant="outline" disabled={busy || open} onClick={() => openForm(c)}>Редактировать</Button>
        <Button size="sm" variant="destructive" disabled={busy || open} onClick={() => remove(c)}>Удалить коннектор</Button>
      </div>
    </li>)}</ul> : <p>Коннекторов пока нет.</p>}
    {error && <p role="alert">{error}</p>}
    {open && <form className="space-y-3 rounded-md border p-4" onSubmit={async event => {
      event.preventDefault();
      const fields = Object.fromEntries(new FormData(event.currentTarget));
      setBusy(true); setError("");
      try {
        setItems(await postSql(url,editing ? {...fields,action:"edit",id:editing.id} : fields));
        setOpen(false);
      } catch (e) { setError(e instanceof Error ? e.message : "Ошибка сохранения."); }
      finally { setBusy(false); }
    }}>
      <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
        <label>Название<Input name="name" defaultValue={editing?.name} required maxLength={120}/></label>
        <label className="grid">Тип базы<select name="kind" value={kind} className={selectClass} onChange={e => setKind(e.target.value as Kind)}>
          {Object.entries(labels).map(([k,name]) => <option key={k} value={k}>{name}</option>)}</select></label>
        <label className="sm:col-span-2">Адрес<Input name="endpoint" required key={kind} defaultValue={editing?.kind === kind ? editing.endpoint : ""}
          placeholder={kind === "oracle" ? "host:1521/service" : kind === "clickhouse" ? "https://host:8443" : "https://host:10099"}/></label>
        <label>Пользователь<Input name="username" defaultValue={editing?.username} required autoComplete="off"/></label>
        <label>{editing ? "Новый пароль" : "Пароль"}<Input name="password" type="password" autoComplete="new-password" placeholder={editing ? "Оставьте пустым, чтобы сохранить пароль" : undefined}/></label>
      </fieldset>
      <div className="flex gap-2"><Button disabled={busy}>Сохранить</Button>
        <Button type="button" variant="outline" disabled={busy} onClick={() => {setOpen(false);setError("");}}>Отмена</Button></div>
    </form>}
  </section>;
}
