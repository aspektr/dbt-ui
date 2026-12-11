import { account } from "@/lib/auth/session";
import { EditorAccess } from "@/components/catalog/editor-access";
import { ObjectForm } from "@/components/catalog/object-form";
import { ReviewStatusForm } from "@/components/catalog/review-status-form";
import { reviewPath, type ReviewQuery } from "@/lib/catalog/review-view";
import { findReview } from "@/lib/catalog/reviews";
import { getCatalogObject, listDictionaryValues } from "@/lib/catalog/repository";
import { notFound } from "next/navigation";

export default async function EditObjectPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<ReviewQuery & { review?: string }>;
}) {
  const { id } = await params;
  const user = await account();
  const query = await searchParams;
  const returnTo = reviewPath(query);
  const fromReview = query.review === "1";
  if (user && (!user.editor || fromReview)) {
    const review = await findReview(id, user);
    if (review && user.editor) return <ObjectForm key={id} objectId={id} reviewVersion={review.version} reviewReturn={returnTo} />;
    if (review) {
      const [object, values] = await Promise.all([getCatalogObject(id), listDictionaryValues()]);
      if (!object) notFound();
      return <ReviewStatusForm review={review} returnTo={returnTo} description={object.description}
        options={values.filter(value => value.category === review.category && value.id !== review.status_id)} />;
    }
    if (fromReview) return <p className="p-6">Объект больше не находится у вас на ревью.</p>;
  }
  return <EditorAccess path={`/objects/${id}/edit`}><ObjectForm key={id} objectId={id} /></EditorAccess>;
}
