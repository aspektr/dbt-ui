import { account, sameOrigin } from "@/lib/auth/session";
import { changeFaq, FaqError, readFaq, type FaqAction } from "@/lib/catalog/faq";

type Context = { params: Promise<{ id: string; thread?: string[] }> };

function failure(error: unknown) {
  if (error instanceof FaqError) return Response.json({ message: error.message }, { status: error.status });
  console.error("FAQ request failed", error);
  return Response.json({ message: "Не удалось загрузить или сохранить обсуждение" }, { status: 500 });
}

export async function GET(_request: Request, ctx: Context) {
  try {
    const { id, thread } = await ctx.params;
    if (thread) throw new FaqError(404, "Страница не найдена");
    return Response.json(await readFaq(id, await account()), { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return failure(error); }
}

async function mutate(request: Request, ctx: Context) {
  try {
    const user = await account();
    if (!user) throw new FaqError(401, "Требуется вход");
    if (!sameOrigin(request)) throw new FaqError(403, "Доступ запрещён");
    const { id, thread } = await ctx.params;
    const threadId = thread?.[0];
    if (thread && (thread.length !== 1 || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(threadId!))) {
      throw new FaqError(404, "Тема не найдена");
    }
    const input = request.method === "DELETE" ? {} : await request.json().catch(() => null);
    if (!input || typeof input !== "object" || Array.isArray(input)) throw new FaqError(400, "Некорректный запрос");
    let action: FaqAction;
    if (request.method === "POST" && !threadId) action = "create";
    else if (!threadId) throw new FaqError(405, "Укажите тему");
    else if (request.method === "DELETE") action = "delete";
    else if (request.method === "PATCH") action = "rename";
    else if (input.kind === "answer" || input.kind === "clarification") action = input.kind;
    else throw new FaqError(400, "Некорректный тип сообщения");
    return Response.json(await changeFaq(id, threadId, user, action, input), { status: action === "create" ? 201 : 200 });
  } catch (error) { return failure(error); }
}

export { mutate as POST, mutate as PATCH, mutate as DELETE };
