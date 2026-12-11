import { redirect } from "next/navigation";
import { account } from "@/lib/auth/session";
import { reviewList } from "@/lib/catalog/reviews";
import { AppHeader } from "@/components/catalog/app-header";
import { ReviewList } from "@/components/catalog/review-list";

export default async function ReviewsPage() {
  const user = await account();
  if (!user) redirect("/login?returnTo=/profile/reviews");
  return <main className="mx-auto max-w-7xl space-y-6 p-4 md:p-6">
    <AppHeader /><ReviewList initial={await reviewList(user)} />
  </main>;
}
