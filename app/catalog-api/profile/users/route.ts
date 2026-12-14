import { account } from "@/lib/auth/session";
import { isLocalAdmin } from "@/lib/auth/local-admin";
import { listKeycloakUsers } from "@/lib/auth/keycloak-users";

export async function GET(request: Request) {
  const user = await account();
  const headers = { "Cache-Control": "private, no-store" };
  if (!isLocalAdmin(user)) return new Response(null, { status: user ? 403 : 401, headers });
  const first = Number(new URL(request.url).searchParams.get("first") ?? 0);
  if (!Number.isSafeInteger(first) || first < 0 || first > 2147483647) return new Response(null, { status: 400, headers });
  try {
    return Response.json(await listKeycloakUsers(first), { headers });
  } catch {
    return Response.json({ message: "Не удалось загрузить пользователей" }, { status: 503, headers });
  }
}
