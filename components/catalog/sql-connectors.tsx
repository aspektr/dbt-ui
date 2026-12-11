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
  const [kind,setKind] = useState<Kind>("oracle");
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  return <section id="connectors" className="space-y-3">
    <div className="flex items-center justify-between"><h1 className="text-2xl font-semibold">Connectors</h1>
      <Button size="sm" onClick={() => setOpen(true)} disabled={open}><Plus />Добавить коннектор</Button></div>
    {items.length ? <ul className="divide-y rounded-md border">{items.map(c => <li key={c.id} className="p-3">
      <strong>{c.name}</strong> · {labels[c.kind]}<div className="break-all text-sm text-muted-foreground">{c.endpoint} · {c.username} · ********</div>
    </li>)}</ul> : <p>Коннекторов пока нет.</p>}
    {open && <form className="space-y-3 rounded-md border p-4" onSubmit={async event => {
      event.preventDefault();
      const fields = Object.fromEntries(new FormData(event.currentTarget));
      setBusy(true); setError("");
      try {
        setItems(await postSql(basePath + "/catalog-api/profile/connectors",fields));
        setOpen(false);
      } catch (e) { setError(e instanceof Error ? e.message : "Ошибка сохранения."); }
      finally { setBusy(false); }
    }}>
      <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
        <label>Название<Input name="name" required maxLength={120}/></label>
        <label className="grid">Тип базы<select name="kind" value={kind} className={selectClass} onChange={e => setKind(e.target.value as Kind)}>
          {Object.entries(labels).map(([k,name]) => <option key={k} value={k}>{name}</option>)}</select></label>
        <label className="sm:col-span-2">Адрес<Input name="endpoint" required key={kind}
          placeholder={kind === "oracle" ? "host:1521/service" : kind === "clickhouse" ? "https://host:8443" : "https://host:10099"}/></label>
        <label>Пользователь<Input name="username" required autoComplete="off"/></label>
        <label>Пароль<Input name="password" type="password" autoComplete="new-password"/></label>
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <div className="flex gap-2"><Button disabled={busy}>Сохранить</Button>
        <Button type="button" variant="outline" disabled={busy} onClick={() => {setOpen(false);setError("");}}>Отмена</Button></div>
    </form>}
  </section>;
}
