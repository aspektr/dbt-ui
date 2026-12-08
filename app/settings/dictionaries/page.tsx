import { EditorAccess } from "@/components/catalog/editor-access";
import { DictionaryManager } from "@/components/catalog/dictionary-manager";

export default function DictionariesPage() {
  return <EditorAccess path="/settings/dictionaries"><DictionaryManager /></EditorAccess>;
}
