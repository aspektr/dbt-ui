"use client";

import { createContext, useContext } from "react";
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
  return <DropdownMenu>
    <DropdownMenuTrigger asChild><Button variant="outline" size="icon-sm" aria-label="Профиль"><CircleUserRound /></Button></DropdownMenuTrigger>
    <DropdownMenuContent align="end">
      {user ? <>
        <DropdownMenuLabel>{user.name} · {user.editor ? "Редактор" : "Читатель"}</DropdownMenuLabel>
        <form method="post" action={basePath + "/auth/logout"}><button className="w-full rounded px-2 py-1 text-left text-sm hover:bg-muted" type="submit">Выйти</button></form>
      </> : <DropdownMenuItem asChild><Link href="/login">Войти</Link></DropdownMenuItem>}
    </DropdownMenuContent>
  </DropdownMenu>;
}
