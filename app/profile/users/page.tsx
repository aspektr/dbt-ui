import { notFound, redirect } from "next/navigation";
import { account } from "@/lib/auth/session";
import { isLocalAdmin } from "@/lib/auth/local-admin";
import { KeycloakUsers } from "@/components/catalog/keycloak-users";

export default async function UsersPage() {
  const user = await account();
  if (!user) redirect("/login?returnTo=/profile/users");
  if (!isLocalAdmin(user)) notFound();
  return <KeycloakUsers />;
}
