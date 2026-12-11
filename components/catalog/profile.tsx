"use client";

import { createContext, useContext, useCallback, useRef, useEffect, useState } from "react";
import { FavoritesProvider, useFavorites } from "./favorites";
import { isLocalAdmin } from "@/lib/auth/local-admin";
import { useReviewRefresh } from "@/hooks/use-review-refresh";
import { CircleUserRound, ClipboardCheck } from "lucide-react";
import { useTheme } from "next-themes";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuCheckboxItem, DropdownMenuLabel } from "@/components/ui/dropdown-menu";
import type { Account } from "@/lib/auth/session";

export const ProfileContext = createContext<{ user: Account | null; basePath: string; reviewCount: number | null }>({ user: null, basePath: "", reviewCount: null });
export function ProfileProvider({ user, basePath, children }: { user: Account | null; basePath: string; children: React.ReactNode }) {
  const [reviewCount, setReviewCount] = useState<number | null>(null);
  const request = useRef<AbortController | null>(null);
  const hasReviewQueue = isLocalAdmin(user) || Boolean(user?.verifiedEmail);
  const refresh = useCallback(async () => {
    request.current?.abort();
    if (!hasReviewQueue) { setReviewCount(0); return; }
    const controller = new AbortController();
    request.current = controller;
    try {
      const result = await fetch(basePath + "/catalog-api/profile/reviews?count=1", { signal: controller.signal, cache: "no-store" });
      if (result.ok) setReviewCount((await result.json()).count);
    } catch { /* Keep the previous count until the next refresh. */ }
  }, [user, hasReviewQueue, basePath]);
  useReviewRefresh(refresh);
  useEffect(() => () => request.current?.abort(), [refresh]);
  return <ProfileContext.Provider value={{ user, basePath, reviewCount }}>{user
    ? <FavoritesProvider key={JSON.stringify([user.issuer, user.subject])} basePath={basePath}>{children}</FavoritesProvider>
    : children}</ProfileContext.Provider>;
}
export const useProfile = () => useContext(ProfileContext);

export function ReviewLink() {
  const { reviewCount } = useProfile();
  return <Link href="/profile/reviews">Объекты на ревью · {reviewCount ?? "…"}</Link>;
}

export function ProfileThemeSwitch() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  return <label className="inline-flex items-center gap-3">
    <input
      type="checkbox"
      role="switch"
      className="size-4 accent-primary"
      disabled={!mounted}
      checked={mounted && theme === "dark"}
      onChange={event => setTheme(event.target.checked ? "dark" : "light")}
    />
    Тёмная тема
  </label>;
}

export function ProfileMenu() {
  const { theme, setTheme } = useTheme();
  const { user, basePath, reviewCount } = useProfile();
  const favorites = useFavorites();
  const [pending, setPending] = useState(0);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!user?.verifiedEmail) return;
    let controller: AbortController | undefined;
    const refresh = async () => {
      controller?.abort();
      controller = new AbortController();
      try {
        const response = await fetch(basePath + "/catalog-api/profile/faq?count=1", { signal: controller.signal, cache: "no-store" });
        if (response.ok) setPending((await response.json()).count);
      } catch { /* Keep the last count during a connection interruption. */ }
    };
    void refresh();
    window.addEventListener("focus", refresh);
    window.addEventListener("faq-changed", refresh);
    return () => {
      controller?.abort();
      window.removeEventListener("focus", refresh);
      window.removeEventListener("faq-changed", refresh);
    };
  }, [basePath, user, open]);
  return <DropdownMenu open={open} onOpenChange={value => { setOpen(value); if (value) window.dispatchEvent(new Event("reviews-changed")); }}>
    <DropdownMenuTrigger asChild>
      <Button variant="outline" size="sm" aria-label={["Профиль", pending && `ожидают ответа: ${pending}`,
        reviewCount && `объекты на ревью: ${reviewCount}`].filter(Boolean).join(", ")}>
        <CircleUserRound />{pending > 0 && <span>{pending}</span>}
        {!!reviewCount && <span className="flex items-center gap-1"><ClipboardCheck />{reviewCount}</span>}
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end">
      {user ? <>
        <DropdownMenuLabel>{user.name} · {user.editor ? "Редактор" : "Читатель"}</DropdownMenuLabel>
        <DropdownMenuItem asChild><Link href="/profile/reviews">Объекты на ревью · {reviewCount ?? "…"}</Link></DropdownMenuItem>
        <DropdownMenuItem asChild><Link href="/profile/favorites">Избранное · {favorites?.items?.length ?? "…"}</Link></DropdownMenuItem>
        <DropdownMenuItem asChild><Link href="/profile">Мои вопросы по данным</Link></DropdownMenuItem>
        {pending > 0 && <DropdownMenuItem asChild><Link href="/profile">Ожидают вашего ответа · {pending}</Link></DropdownMenuItem>}
        <form method="post" action={basePath + "/auth/logout"}><button className="w-full rounded px-2 py-1 text-left text-sm hover:bg-muted" type="submit">Выйти</button></form>
      </> : <DropdownMenuItem asChild><Link href="/login">Войти</Link></DropdownMenuItem>}
      <DropdownMenuCheckboxItem checked={theme === "dark"} onCheckedChange={checked => setTheme(checked ? "dark" : "light")}>
        Тёмная тема
      </DropdownMenuCheckboxItem>
    </DropdownMenuContent>
  </DropdownMenu>;
}
