"use client";

import { useEffect, useState } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { getObjectAdditional, saveObjectAdditional } from "@/lib/catalog/editor-client";

export function ObjectAdditionalPanel({ objectId, onSaved }: {
  objectId: string;
  onSaved?: (changes: { updated_at: string; updated_by: string }) => void;
}) {
  const [saved, setSaved] = useState<string | null>(null);
  const [canEdit, setCanEdit] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    getObjectAdditional(objectId).then(({ markdown, canEdit }) => {
      if (active) {
        setSaved(markdown);
        setCanEdit(canEdit);
      }
    }).catch(() => {
      if (active) setError("Не удалось загрузить дополнительную информацию.");
    });
    return () => { active = false; };
  }, [objectId, attempt]);

  async function save() {
    if (draft === null || saving) return;
    setSaving(true);
    setError("");
    try {
      const { markdown, updated_at, updated_by } = await saveObjectAdditional(objectId, draft);
      setSaved(markdown);
      setDraft(null);
      onSaved?.({ updated_at, updated_by });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Не удалось сохранить текст.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="space-y-4 rounded-lg border bg-card p-5 text-base">
      {error && <p role="alert" className="text-destructive">{error}</p>}
      {saved === null ? (
        error ? <Button variant="outline" onClick={() => { setError(""); setAttempt(attempt + 1); }}>Повторить</Button>
          : <p role="status">Загрузка…</p>
      ) : draft !== null ? (
        <>
          <Label htmlFor="additional-markdown">Текст в формате Markdown</Label>
          <Textarea id="additional-markdown" className="min-h-56 font-mono" value={draft}
            disabled={saving} onChange={event => setDraft(event.target.value)} />
          <div className="flex gap-2">
            <Button disabled={saving} onClick={save}>{saving ? "Сохранение…" : "Сохранить"}</Button>
            <Button variant="outline" disabled={saving} onClick={() => { setDraft(null); setError(""); }}>Отмена</Button>
          </div>
        </>
      ) : (
        <>
          {saved.trim() ? (
            <div className="space-y-3 overflow-x-auto break-words leading-relaxed [&_h1]:text-2xl [&_h2]:text-xl [&_h3]:text-lg [&_:is(h1,h2,h3,h4,h5,h6)]:font-semibold [&_a]:underline [&_ul]:list-disc [&_ol]:list-decimal [&_:is(ol,ul)]:pl-6 [&_blockquote]:border-l-2 [&_blockquote]:pl-4 [&_pre]:overflow-auto [&_pre]:rounded [&_pre]:bg-muted [&_pre]:p-3 [&_th]:border [&_td]:border [&_:is(td,th)]:px-2">
              <Markdown remarkPlugins={[remarkGfm]} skipHtml>{saved}</Markdown>
            </div>
          ) : <p className="text-muted-foreground">Дополнительная информация пока не заполнена</p>}
          {canEdit && <Button variant="outline" onClick={() => setDraft(saved)}>{saved.trim() ? "Редактировать" : "Добавить"}</Button>}
        </>
      )}
    </section>
  );
}
