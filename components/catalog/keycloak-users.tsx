"use client";

import { useEffect, useState } from "react";
import { AppHeader } from "./app-header";
import { useProfile } from "./profile";
import { Button } from "@/components/ui/button";
import type { UserPage } from "@/lib/auth/keycloak-users";

export function KeycloakUsers() {
  const { basePath } = useProfile();
  const [first, setFirst] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [data, setData] = useState<UserPage | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    setData(null);
    setFailed(false);
    async function load() {
      try {
        const result = await fetch(basePath + "/catalog-api/profile/users?first=" + first,
          { signal: controller.signal, cache: "no-store" });
        if (!result.ok) throw new Error();
        const page: UserPage = await result.json();
        if (!controller.signal.aborted) setData(page);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }
    void load();
    return () => controller.abort();
  }, [basePath, first, attempt]);
  return <main className="mx-auto max-w-5xl space-y-6 p-4 md:p-6">
    <AppHeader />
    <h1 className="text-2xl font-semibold">Пользователи</h1>
    {failed ? <div role="alert" className="space-y-2"><p>Не удалось загрузить пользователей</p>
      <Button onClick={() => setAttempt(value => value + 1)}>Повторить</Button></div>
      : !data ? <p role="status">Загрузка…</p> : <>
        {data.users.length ? <div className="overflow-x-auto"><table className="w-full text-left text-sm">
          <thead><tr>{["Логин", "Электронная почта", "Имя", "Последний вход в DBT-UI"].map(label => <th className="p-2" key={label}>{label}</th>)}</tr></thead>
          <tbody>{data.users.map(user => <tr key={user.username} className="border-t">
            <td className="p-2">{user.username}</td><td className="p-2">{user.email ?? "Не указана"}</td>
            <td className="p-2">{user.name || "—"}</td>
            <td className="p-2">{user.lastLogin ? <time dateTime={user.lastLogin}>{new Date(user.lastLogin).toLocaleString("ru-RU")}</time> : "Нет данных"}</td>
          </tr>)}</tbody></table></div> : <p>Пользователи не найдены</p>}
        {(first > 0 || data.next !== null) && <nav aria-label="Страницы пользователей" className="flex gap-2">
          <Button disabled={!first} variant="outline" onClick={() => setFirst(Math.max(0, first - 50))}>Назад</Button>
          <Button disabled={data.next === null} onClick={() => { if (data.next !== null) setFirst(data.next); }}>Далее</Button>
        </nav>}
      </>}
  </main>;
}
