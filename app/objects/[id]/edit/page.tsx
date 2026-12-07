import { ObjectForm } from "@/components/catalog/object-form";

export default async function EditObjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ObjectForm objectId={id} />;
}
