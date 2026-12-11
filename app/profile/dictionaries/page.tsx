import { notFound, redirect } from "next/navigation";
import { account } from "@/lib/auth/session";
import { isLocalAdmin } from "@/lib/auth/local-admin";
import { getDirectoryModes } from "@/lib/catalog/dictionary-modes-repository";
import { DirectoryModesManager } from "@/components/catalog/directory-modes-manager";

export default async function DirectoryModesPage() {
  const user = await account();
  if (!user) redirect("/login?returnTo=/profile/dictionaries");
  if (!isLocalAdmin(user)) notFound();
  return <DirectoryModesManager initial={await getDirectoryModes()} />;
}
