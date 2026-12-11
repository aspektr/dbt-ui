import { account, sameOrigin } from "@/lib/auth/session";
import { changeReviewStatus, ReviewError } from "@/lib/catalog/reviews";

export async function PATCH(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await account();
  if (!user) return Response.json({ message: "Требуется вход" }, { status: 401 });
  if (!sameOrigin(request)) return Response.json({ message: "Доступ запрещён" }, { status: 403 });
  const body = await request.json().catch(() => null);
  if (typeof body?.status_id !== "string" || !Number.isSafeInteger(body.version) ||
      Object.keys(body).some(key => key !== "status_id" && key !== "version")) {
    return Response.json({ message: "Укажите статус и версию объекта" }, { status: 400 });
  }
  try {
    await changeReviewStatus((await ctx.params).id, user, body.version, body.status_id);
    return new Response(null, { status: 204 });
  } catch (error) {
    if (error instanceof ReviewError) return Response.json({ message: error.message }, { status: error.status });
    throw error;
  }
}
