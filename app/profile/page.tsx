import { ReferenceTimezoneSettings } from "@/components/catalog/reference-timezones";
import { referenceTimezones } from "@/lib/catalog/reference-timezone-settings";
import { isLocalAdmin } from "@/lib/auth/local-admin";
import Link from "next/link";
import { redirect } from "next/navigation";
import { FavoritesLink } from "@/components/catalog/favorites";
import { ReviewLink } from "@/components/catalog/profile";
import { AppHeader } from "@/components/catalog/app-header";
import { account } from "@/lib/auth/session";

export default async function ProfilePage() {
  const user = await account();
  if (!user) redirect("/login?returnTo=/profile");
  return <main className="mx-auto max-w-7xl space-y-6 p-4 md:p-6">
    <AppHeader />
    <div className="mx-auto max-w-4xl space-y-6">
      <h1 className="text-2xl font-semibold">Профиль · {user.name}</h1>
      <nav aria-label="Разделы профиля" className="flex flex-wrap gap-4">
        <ReviewLink /><FavoritesLink />
        <Link href="/profile/questions">Мои вопросы по данным</Link>
        {user.editor && <Link href="/profile/connectors">БД коннекторы</Link>}
      </nav>
      {isLocalAdmin(user) && <ReferenceTimezoneSettings initial={await referenceTimezones()} />}
    </div>
  </main>;
}
