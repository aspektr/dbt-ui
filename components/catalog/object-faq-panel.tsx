"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { faqPath, faqStatus, type ObjectFaq } from "@/lib/catalog/faq-types";
import { useProfile } from "./profile";

async function requestJson<T>(url: string, options: RequestInit): Promise<T> {
  const response = await fetch(url, { ...options, cache: "no-store" });
  const data = await response.json();
  if (!response.ok) throw new Error(data.message || "Ошибка запроса");
  return data;
}

export function ObjectFaqPanel({ objectId, initialThread, initialAsk }: {
  objectId: string; initialThread?: string; initialAsk: boolean;
}) {
  const { user, basePath } = useProfile();
  const url = basePath + "/catalog-api/objects/" + encodeURIComponent(objectId) + "/faq";
  const [faq, setFaq] = useState<ObjectFaq | null>(null);
  const [selected, select] = useState(initialThread);
  const [asking, setAsking] = useState(initialAsk);
  const [renaming, setRenaming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [revision, reload] = useState(0);
  const linkedTopic = useRef<HTMLElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    requestJson<ObjectFaq>(url, { signal: controller.signal }).then(data => {
      if (!controller.signal.aborted) setFaq(data);
    }).catch(e => {
      if (!controller.signal.aborted) setError(e.message);
    });
    return () => controller.abort();
  }, [url, revision]);

  const loaded = !!faq;
  useEffect(() => {
    if (loaded && initialThread) linkedTopic.current?.scrollIntoView({ block: "nearest" });
  }, [loaded, initialThread]);

  async function save(method: string, thread?: string, input?: Record<string, unknown>) {
    setBusy(true);
    setError("");
    try {
      const result = await requestJson<{ id: string }>(url + (thread ? "/" + thread : ""), {
        method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(input),
      });
      select(method === "DELETE" ? undefined : result.id);
      setAsking(false);
      setRenaming(false);
      setFaq(null);
      reload(n => n + 1);
      window.dispatchEvent(new Event("faq-changed"));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось сохранить изменения");
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>, method: string, thread?: string) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    if (submitter instanceof HTMLButtonElement && submitter.name) form.set(submitter.name, submitter.value);
    void save(method, thread, Object.fromEntries(form));
  }

  return <div className="space-y-4">
    {error && <div role="alert" className="space-x-2 text-destructive">{error}
      <Button size="sm" variant="outline" onClick={() => { setError(""); reload(n => n + 1); }}>Обновить</Button>
    </div>}
    {!faq ? !error && <p role="status">Загрузка вопросов…</p> : <>
      {!faq.threads.length && <p className="text-muted-foreground">По этому объекту пока нет вопросов.</p>}
      {user ? asking ? <form className="grid gap-3" onSubmit={e => submit(e, "POST")}>
        <label>Тема<Input name="title" required maxLength={200} autoFocus /></label>
        <label>Вопрос<Textarea name="body" required maxLength={10000} /></label>
        <div className="flex gap-2">
          <Button disabled={busy}>Опубликовать вопрос</Button>
          <Button type="button" variant="outline" disabled={busy} onClick={() => setAsking(false)}>Отмена</Button>
        </div>
      </form> : <Button onClick={() => setAsking(true)}>Задать вопрос</Button> :
        <Button asChild><Link href={"/login?returnTo=" + encodeURIComponent(faqPath(objectId) + "?ask=1")}>Задать вопрос</Link></Button>}
      {selected && !faq.threads.some(t => t.id === selected) && <p role="status">Тема недоступна.</p>}
      {faq.threads.map(t => <article key={t.id} ref={initialThread === t.id ? linkedTopic : undefined} className="space-y-2 rounded-md border p-3">
        <button type="button" className="flex w-full flex-wrap items-center justify-between gap-2 text-left"
          aria-expanded={selected === t.id} onClick={() => { select(selected === t.id ? undefined : t.id); setRenaming(false); }}>
          <span className="min-w-0 break-words font-medium">{t.title}</span>
          <Badge variant={t.answered ? "secondary" : "outline"}>{faqStatus(t.answered)}</Badge>
        </button>
        {selected === t.id && <div className="space-y-3 border-t pt-3">
          <div><strong>{t.author_name}</strong><p className="whitespace-pre-wrap break-words">{t.question}</p></div>
          {t.messages.map(m => <div key={m.id} className="border-l-2 pl-3">
            <div className="text-muted-foreground">{m.kind === "answer" ? "Ответ" : "Уточнение"} · {m.author_name}</div>
            <p className="whitespace-pre-wrap break-words">{m.body}</p>
          </div>)}
          <Link href={faqPath(objectId, t.id)} className="text-sm underline">Ссылка на тему</Link>
          {(faq.canModerate || t.mine) && <form className="grid gap-2" onSubmit={e => submit(e, "POST", t.id)}>
            <label>Сообщение<Textarea name="body" required maxLength={10000} /></label>
            <div className="flex flex-wrap gap-2">
              {faq.canModerate && <Button disabled={busy} name="kind" value="answer">Ответить</Button>}
              {t.mine && <Button disabled={busy} name="kind" value="clarification">Добавить уточнение</Button>}
            </div>
          </form>}
          {faq.canManageThreads && (renaming ? <form className="grid gap-2" onSubmit={e => submit(e, "PATCH", t.id)}>
            <label>Название темы<Input name="title" defaultValue={t.title} required maxLength={200} /></label>
            <div className="flex gap-2"><Button disabled={busy}>Сохранить название</Button>
              <Button type="button" variant="outline" onClick={() => setRenaming(false)}>Отмена</Button></div>
          </form> : <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => setRenaming(true)}>Переименовать тему</Button>
            <Button variant="destructive" size="sm" disabled={busy} onClick={() => {
              if (window.confirm(`Удалить тему «${t.title}» со всей перепиской?`)) void save("DELETE", t.id);
            }}>Удалить тему</Button>
          </div>)}
        </div>}
      </article>)}
    </>}
  </div>;
}
