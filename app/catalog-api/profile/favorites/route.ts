import { account } from "@/lib/auth/session";
import { favoriteList } from "@/lib/catalog/favorites";

export async function GET() {
  const user = await account();
  if (!user) return Response.json({ message: "Требуется вход" }, { status: 401 });
  return Response.json(await favoriteList(user), { headers: { "Cache-Control": "private, no-store" } });
}
