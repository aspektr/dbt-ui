import { notFound } from "next/navigation";
import { AppHeader } from "@/components/catalog/app-header";
import { ObjectDetails } from "@/components/catalog/object-details";
import { getCatalogObject } from "@/lib/catalog/repository";
import { recordToDetails } from "@/lib/catalog/manual";

export default async function ObjectFaqPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ thread?: string; ask?: string }>;
}) {
  const { id } = await params;
  const { thread, ask } = await searchParams;
  const object = await getCatalogObject(id);
  if (!object) notFound();
  return <main className="mx-auto max-w-4xl space-y-5 p-4">
    <AppHeader />
    <h1 className="text-2xl font-semibold">{object.name}</h1>
    <ObjectDetails key={id + (thread ?? "") + (ask ?? "")} details={recordToDetails(object)} initialFaq thread={thread} ask={ask === "1"} />
  </main>;
}
