import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { account, basePath, returnPath } from "@/lib/auth/session";
import { hasKeycloak } from "@/lib/auth/keycloak";

export default async function LoginPage({ searchParams }: {
  searchParams: Promise<{ returnTo?: string; error?: string }>;
}) {
  const { returnTo, error } = await searchParams;
  const destination = returnPath(returnTo);
  const user = await account();
  return <main className="mx-auto mt-16 max-w-sm space-y-5 px-4">
    <h1 className="text-2xl font-semibold">{user ? "Профиль" : "Вход в каталог"}</h1>
    {user ? <p>{user.name} · {user.editor ? "Редактор" : "Читатель"}</p> : <>
      {error && <p role="alert">{error === "credentials" ? "Неверный пароль." : "Не удалось войти через Keycloak. Попробуйте ещё раз."}</p>}
      {hasKeycloak() && <Button asChild><a href={basePath + "/auth/keycloak?returnTo=" + encodeURIComponent(destination)}>Войти через Keycloak</a></Button>}
      {process.env.LOCAL_ADMIN_PASSWORD && <form className="grid gap-3" method="post" action={basePath + "/auth/admin"}>
        <label htmlFor="password">Пароль локального администратора admin</label>
        <Input id="password" name="password" type="password" required autoComplete="current-password" />
        <input type="hidden" name="returnTo" value={destination} />
        <Button type="submit" variant="outline">Войти как admin</Button>
      </form>}
      {!hasKeycloak() && !process.env.LOCAL_ADMIN_PASSWORD && <p>Вход не настроен.</p>}
    </>}
    <Link className="block underline" href="/">Вернуться в каталог</Link>
  </main>;
}
