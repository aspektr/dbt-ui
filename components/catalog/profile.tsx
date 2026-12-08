"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { CircleUserRound } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel } from "@/components/ui/dropdown-menu";
import type { Account } from "@/lib/auth/session";

export const ProfileContext = createContext<{ user: Account | null; basePath: string }>({ user: null, basePath: "" });
export function ProfileProvider({ user, basePath, children }: { user: Account | null; basePath: string; children: React.ReactNode }) {
  return <ProfileContext.Provider value={{ user, basePath }}>{children}</ProfileContext.Provider>;
}
export const useProfile = () => useContext(ProfileContext);

export function ProfileMenu() {
  const { user, basePath } = useProfile();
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
  return <DropdownMenu open={open} onOpenChange={setOpen}>
    <DropdownMenuTrigger asChild><Button variant="outline" size="sm" aria-label={pending ? `Профиль, ожидают ответа: ${pending}` : "Профиль"}><CircleUserRound />{pending > 0 && <span>{pending}</span>}</Button></DropdownMenuTrigger>
    <DropdownMenuContent align="end">
      {user ? <>
        <DropdownMenuLabel>{user.name} · {user.editor ? "Редактор" : "Читатель"}</DropdownMenuLabel>
        <DropdownMenuItem asChild><Link href="/profile">Мои вопросы по данным</Link></DropdownMenuItem>
        {pending > 0 && <DropdownMenuItem asChild><Link href="/profile">Ожидают вашего ответа · {pending}</Link></DropdownMenuItem>}
        <form method="post" action={basePath + "/auth/logout"}><button className="w-full rounded px-2 py-1 text-left text-sm hover:bg-muted" type="submit">Выйти</button></form>
      </> : <DropdownMenuItem asChild><Link href="/login">Войти</Link></DropdownMenuItem>}
    </DropdownMenuContent>
  </DropdownMenu>;
}
