"use client";

import {useEffect,useState} from "react";
import Link from "next/link";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Textarea} from "@/components/ui/textarea";
import {Tabs,TabsList,TabsTrigger,TabsContent} from "@/components/ui/tabs";
import {useProfile} from "./profile";
import {labels,postSql,selectClass} from "./sql-connectors";
import type {Connector,SavedQuery} from "@/lib/object-sql/types";

type Entry = Pick<SavedQuery,"id"|"name">;
const blank: SavedQuery = {id:"",connector:"",name:"",statement:"",comment:"",result:null};

export function ObjectSql({objectId}:{objectId:string}) {
  const {basePath} = useProfile();
  const url = basePath + "/catalog-api/objects/" + encodeURIComponent(objectId) + "/sql";
  const [connectors,setConnectors] = useState<Connector[]>([]);
  const [queries,setQueries] = useState<Entry[]>([]);
  const [draft,setDraft] = useState<SavedQuery|null>(null);
  const [busy,setBusy] = useState(true);
  const [error,setError] = useState("");
  const [tab,setTab] = useState("code");
  useEffect(() => {
    let active = true;
    postSql(url,{action:"list"}).then(data => {
      if (active) {setConnectors(data.connectors);setQueries(data.queries);}
    }).catch(e => {if (active) setError(e.message);}).finally(() => {if (active) setBusy(false);});
    return () => {active=false;};
  },[url]);
  async function action(fn:() => Promise<void>) {
    setBusy(true);setError("");
    try {await fn();} catch (e) {setError(e instanceof Error ? e.message : "Ошибка запроса.");}
    finally {setBusy(false);}
  }
  function change(values:Partial<SavedQuery>) {
    setDraft(previous => previous && {...previous,...values});
  }
  return <section className="space-y-4">
    <div className="flex items-center justify-between"><h2 className="font-semibold">Сохранённые запросы</h2>
      <Button type="button" disabled={busy} onClick={() => {setDraft({...blank});setTab("code");setError("");}}>+ SQL</Button></div>
    {queries.length ? <ul className="divide-y rounded-md border">{queries.map(q => <li key={q.id} className="flex items-center gap-2 pr-2">
      <button type="button" className="block w-full p-3 text-left hover:bg-muted" disabled={busy}
        onClick={() => action(async () => {setDraft(await postSql(url,{action:"open",id:q.id}));setTab("code");})}>{q.name}</button>
      <Button type="button" size="sm" variant="destructive" disabled={busy} onClick={() => {
        if (!window.confirm(`Удалить запрос «${q.name}» вместе с результатом и комментарием?`)) return;
        void action(async () => {
          await postSql(url,{action:"delete",id:q.id});
          setQueries(items => items.filter(item => item.id !== q.id));
          setDraft(current => current?.id === q.id ? null : current);
        });
      }}>Удалить запрос</Button>
    </li>)}</ul> : !busy && <p>Сохранённых запросов пока нет.</p>}
    {busy && <p role="status">Подождите…</p>}
    {error && <p role="alert">{error}</p>}
    {draft && <fieldset disabled={busy} className="grid min-w-0 gap-4 rounded-md border p-4">
      <label className="grid gap-1">Коннектор<select className={selectClass} value={draft.connector}
        onChange={e => change({connector:e.target.value,result:null})}><option value="">Выберите коннектор</option>
        {connectors.map(c => <option key={c.id} value={c.id}>{c.name} · {labels[c.kind]}</option>)}</select></label>
      {!connectors.length && <Link className="underline" href="/profile/connectors">Добавить коннектор в профиле</Link>}
      {draft.id && !draft.connector && <p>Коннектор удалён. Для выполнения запроса выберите другой.</p>}
      {(draft.connector || draft.id) && <>
        <label>Название запроса<Input value={draft.name} maxLength={120} onChange={e => change({name:e.target.value})}/></label>
        <Tabs value={tab} onValueChange={setTab}><TabsList><TabsTrigger value="code">Редактор SQL</TabsTrigger>
          <TabsTrigger value="result">Результат</TabsTrigger></TabsList>
          <TabsContent value="code"><Textarea aria-label="Код SQL" spellCheck={false} maxLength={64000} className="min-h-48 font-mono"
            value={draft.statement} onChange={e => change({statement:e.target.value,result:null})}/></TabsContent>
          <TabsContent value="result">{draft.result ? <div className="space-y-2">
            <p>{draft.result.rows.length} строк{draft.result.truncated && " · результат ограничен"}</p>
            <div className="max-h-96 overflow-auto"><table className="w-full text-sm"><thead><tr>
              {draft.result.columns.map((c,i) => <th key={i} className="border p-2 text-left">{c}</th>)}</tr></thead>
              <tbody>{draft.result.rows.map((r,i) => <tr key={i}>{r.map((v,j) => <td key={j} className="border p-2">{v ?? "NULL"}</td>)}</tr>)}</tbody>
            </table></div></div> : <p>Выполните запрос, чтобы увидеть результат.</p>}</TabsContent>
        </Tabs>
        <label>Комментарий<Textarea value={draft.comment} maxLength={8000} onChange={e => change({comment:e.target.value})}/></label>
        <div className="flex flex-wrap gap-2"><Button type="button" disabled={!draft.connector || !draft.statement.trim()} onClick={() => action(async () => {
          change({result:null});
          const result = await postSql(url,{action:"run",statement:draft.statement,connector:draft.connector});
          change({result});setTab("result");
        })}>Выполнить</Button>
        <Button type="button" variant="outline" disabled={!draft.connector || !draft.name.trim() || !draft.statement.trim()} onClick={() => action(async () => {
          const saved:Entry = await postSql(url,{action:"save",...draft});
          change(saved);setQueries(items => [saved,...items.filter(q => q.id !== saved.id)]);
        })}>Сохранить запрос</Button></div>
      </>}
    </fieldset>}
  </section>;
}
