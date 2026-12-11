import { account, sameOrigin } from "@/lib/auth/session";
import { setFavorite } from "@/lib/catalog/favorites";

async function update(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await account();
  if (!user) return Response.json({ message: "Требуется вход" }, { status: 401 });
  if (!sameOrigin(request)) return Response.json({ message: "Доступ запрещён" }, { status: 403 });
  const { id } = await params;
  if (!await setFavorite(user, id, request.method === "PUT")) {
    return Response.json({ message: "Объект больше недоступен" }, { status: 404 });
  }
  return new Response(null, { status: 204 });
}

export { update as PUT, update as DELETE };
