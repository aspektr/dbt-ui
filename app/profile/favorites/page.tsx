import { redirect } from "next/navigation";
import { account } from "@/lib/auth/session";
import { AppHeader } from "@/components/catalog/app-header";
import { FavoritesList } from "@/components/catalog/review-list";

export default async function FavoritesPage() {
  if (!await account()) redirect("/login?returnTo=/profile/favorites");
  return <main className="mx-auto max-w-7xl space-y-6 p-4 md:p-6">
    <AppHeader /><FavoritesList />
  </main>;
}
