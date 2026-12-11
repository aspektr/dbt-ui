"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Heart } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import type { Favorite } from "@/lib/catalog/favorites";

type State = {
  items: Favorite[] | null;
  ids: Set<string>;
  pending: Set<string>;
  toggle: (id: string, saved: boolean) => Promise<void>;
};
const Favorites = createContext<State | null>(null);
export const useFavorites = () => useContext(Favorites);

export function FavoritesProvider({ basePath, children }: { basePath: string; children: React.ReactNode }) {
  const [items, setItems] = useState<Favorite[] | null>(null);
  const ids = useMemo(() => new Set(items?.map(item => item.id)), [items]);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(new Set<string>());
  const active = useRef(new Set<string>());
  const revision = useRef(0);
  const url = basePath + "/catalog-api/profile/favorites";
  const refresh = useCallback(async () => {
    const version = ++revision.current;
    try {
      const response = await fetch(url, { cache: "no-store" });
      if (!response.ok) throw new Error();
      const list: Favorite[] = await response.json();
      if (version === revision.current) {
        setItems(list);
        setError("");
      }
    } catch {
      if (version === revision.current) setError("Не удалось загрузить избранное.");
    }
  }, [url]);
  useEffect(() => {
    void refresh();
    window.addEventListener("focus", refresh);
    return () => {
      revision.current++;
      window.removeEventListener("focus", refresh);
    };
  }, [refresh]);

  async function toggle(id: string, saved: boolean) {
    if (active.current.has(id)) return;
    active.current.add(id);
    setPending(new Set(active.current));
    try {
      const response = await fetch(url + "/" + encodeURIComponent(id), { method: saved ? "DELETE" : "PUT" });
      if (!response.ok) throw new Error();
      await refresh();
    } catch {
      setError("Не удалось изменить избранное. Попробуйте ещё раз.");
    } finally {
      active.current.delete(id);
      setPending(new Set(active.current));
    }
  }

  return <Favorites.Provider value={{ items, ids, pending, toggle }}>
    {children}
    {error && <div role="alert" className="fixed bottom-4 left-4 z-[100] rounded-md border bg-background p-3 shadow">
      {error} <button className="underline" onClick={refresh}>Обновить</button>
    </div>}
  </Favorites.Provider>;
}

export function FavoriteButton({ id, name }: { id: string; name?: string }) {
  const state = useFavorites();
  if (!state) return null;
  const saved = state.ids.has(id);
  const label = saved ? "Удалить из избранного" : "Добавить в избранное";
  return <Button type="button" size="icon" variant="ghost" className="relative shrink-0"
    aria-label={name ? label + " · " + name : label} title={label} aria-pressed={saved}
    disabled={!state.items || state.pending.has(id)} onClick={() => state.toggle(id, saved)}>
    <Heart className={saved ? "fill-primary text-primary" : "text-primary"} />
  </Button>;
}

export function FavoritesLink() {
  const state = useFavorites();
  return <Link href="/profile/favorites">Избранное · {state?.items?.length ?? "…"}</Link>;
}
