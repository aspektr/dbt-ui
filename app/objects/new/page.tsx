import { EditorAccess } from "@/components/catalog/editor-access";
import { ObjectForm } from "@/components/catalog/object-form";

export default function NewObjectPage() {
  return <EditorAccess path="/objects/new"><ObjectForm /></EditorAccess>;
}
