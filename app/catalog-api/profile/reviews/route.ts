import { account } from "@/lib/auth/session";
import { reviewCount, reviewList } from "@/lib/catalog/reviews";

export async function GET(request: Request) {
  const user = await account();
  if (!user) return Response.json({ message: "Требуется вход" }, { status: 401 });
  const data = new URL(request.url).searchParams.get("count") === "1"
    ? { count: await reviewCount(user) } : await reviewList(user);
  return Response.json(data, { headers: { "Cache-Control": "private, no-store" } });
}
