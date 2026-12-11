import { redirect } from "next/navigation";
import { AppHeader } from "@/components/catalog/app-header";
import { SqlConnectors } from "@/components/catalog/sql-connectors";
import { account } from "@/lib/auth/session";
import { listConnectors } from "@/lib/object-sql/connectors";

export default async function ConnectorsPage() {
  const user = await account();
  if (!user) redirect("/login?returnTo=/profile/connectors");
  if (!user.editor) redirect("/profile");
  return <main className="mx-auto max-w-7xl space-y-6 p-4 md:p-6">
    <AppHeader />
    <div className="mx-auto max-w-4xl"><SqlConnectors initial={await listConnectors(user)} /></div>
  </main>;
}
