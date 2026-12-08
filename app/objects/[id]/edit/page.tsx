import { EditorAccess } from "@/components/catalog/editor-access";
import { ObjectForm } from "@/components/catalog/object-form";

export default async function EditObjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <EditorAccess path={`/objects/${id}/edit`}><ObjectForm objectId={id} /></EditorAccess>;
}
