import { ensureDatabase, sql } from "@/lib/db";

type RealmUser = { id: string; username: string; email?: string; firstName?: string; lastName?: string; serviceAccountClientId?: string };
export type UserPage = {
  users: { username: string; name: string; email: string | null; lastLogin: string | null }[];
  next: number | null;
};

export async function listKeycloakUsers(first: number): Promise<UserPage> {
  const issuer = process.env.KEYCLOAK_ISSUER;
  const clientId = process.env.KEYCLOAK_DIRECTORY_CLIENT_ID;
  const secret = process.env.KEYCLOAK_DIRECTORY_CLIENT_SECRET;
  if (!issuer || !clientId || !secret) throw new Error("Directory is not configured");
  const url = new URL(issuer);
  const realm = url.pathname.match(/^(.*)\/realms\/([^/]+)$/);
  if (!realm || url.search || url.hash || url.username || url.password ||
      !(url.protocol === "https:" || (url.protocol === "http:" && process.env.KEYCLOAK_DEV_HTTP === "true"))) {
    throw new Error("Invalid directory configuration");
  }
  const options = { cache: "no-store", redirect: "error" } as const;
  const token = await fetch(issuer + "/protocol/openid-connect/token", {
    ...options, signal: AbortSignal.timeout(8000), method: "POST",
    body: new URLSearchParams({ grant_type: "client_credentials", client_id: clientId, client_secret: secret }),
  });
  if (!token.ok) throw new Error("Directory authentication failed");
  const { access_token } = await token.json();
  if (typeof access_token !== "string" || !access_token) throw new Error("Invalid directory token");

  const size = 50;
  url.pathname = realm[1] + "/admin/realms/" + realm[2] + "/users";
  url.search = new URLSearchParams({ first: String(first), max: String(size + 1), briefRepresentation: "false" }).toString();
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(8000),
    headers: { Authorization: "Bearer " + access_token } });
  if (!response.ok) throw new Error("Directory request failed");
  const records: RealmUser[] = await response.json();
  const users = records.slice(0, size).filter(user => !user.serviceAccountClientId);
  await ensureDatabase();
  const logins = await sql<{ subject: string; last_login: Date }[]>`
    SELECT subject, last_login FROM keycloak_user_logins WHERE issuer = ${issuer}
    AND subject = ANY(${sql.array(users.map(user => user.id))}::text[])`;
  const dates = new Map(logins.map(row => [row.subject, row.last_login.toISOString()]));
  return { users: users.map(user => ({ username: user.username, email: user.email?.trim() || null,
    name: [user.firstName, user.lastName].filter(Boolean).join(" "), lastLogin: dates.get(user.id) ?? null })),
    next: records.length > size ? first + size : null };
}
