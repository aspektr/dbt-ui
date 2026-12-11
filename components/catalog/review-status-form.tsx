"use client";

import { FavoriteButton } from "./favorites";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { withBasePath } from "@/lib/catalog/client";
import type { DictionaryValue } from "@/lib/catalog/editor-types";
import type { Review } from "@/lib/catalog/reviews";

export function ReviewStatusForm({ review, options, description, returnTo }: {
  review: Review; options: DictionaryValue[]; description: string; returnTo: string;
}) {
  const router = useRouter();
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  async function save() {
    setSaving(true);
    setError("");
    try {
      const response = await fetch(withBasePath(`/catalog-api/objects/${review.id}/review-status`), {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status_id: status, version: review.version }),
      });
      if (!response.ok) throw new Error((await response.json()).message);
      window.dispatchEvent(new Event("reviews-changed"));
      router.push(returnTo);
      router.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Не удалось изменить статус");
    } finally { setSaving(false); }
  }
  return <section className="mx-auto max-w-3xl space-y-4 p-6">
    <Link href={returnTo} className="underline">Объекты на ревью</Link>
    <div className="flex items-start justify-between gap-2"><h1 className="min-w-0 break-words text-2xl font-semibold">{review.name}</h1>
      <FavoriteButton id={review.id} name={review.name} /></div><p>{description}</p>
    <p>Текущий статус · {review.status}</p>
    <label className="grid gap-1">Новый статус
      <select value={status} onChange={event => setStatus(event.target.value)} className="rounded border bg-background p-2">
        <option value="">Выберите статус</option>
        {options.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
      </select>
    </label>
    {error && <p role="alert">{error}</p>}
    <Button disabled={saving || !status} onClick={save}>Сохранить статус</Button>
  </section>;
}
