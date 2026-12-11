"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useReviewRefresh } from "@/hooks/use-review-refresh";
import { REVIEW_ROLES } from "@/lib/catalog/editor-types";
import type { Review } from "@/lib/catalog/reviews";

export function ReviewList({ initial }: { initial: Review[] }) {
  const router = useRouter();
  useReviewRefresh(router.refresh);
  return <section className="mx-auto max-w-4xl space-y-4">
    <h1 className="text-2xl font-semibold">Объекты на ревью · {initial.length}</h1>
    {initial.length ? <ul className="divide-y rounded-md border">{initial.map(item =>
      <li key={item.id}><Link href={`/objects/${encodeURIComponent(item.id)}/edit?review=1`} className="block p-3 hover:bg-muted">
        <div className="font-medium">{item.name}</div>
        <div className="text-sm">{item.status} · {item.roles.map(role => REVIEW_ROLES[role]).join(", ")}</div>
      </Link></li>)}</ul> : <p>У вас нет объектов на ревью.</p>}
  </section>;
}
