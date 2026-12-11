import { NextResponse } from "next/server";
import { account, sameOrigin } from "@/lib/auth/session";
import { getObjectAdditional, saveObjectAdditional } from "@/lib/catalog/repository";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Context) {
  const result = await getObjectAdditional((await params).id, await account());
  return NextResponse.json(result ?? { message: "Объект не найден" }, {
    status: result ? 200 : 404,
    headers: { "Cache-Control": "private, no-store" },
  });
}

export async function PATCH(request: Request, { params }: Context) {
  const actor = await account();
  if (!actor) return NextResponse.json({ message: "Требуется вход" }, { status: 401 });
  if (!sameOrigin(request)) return NextResponse.json({ message: "Доступ запрещён" }, { status: 403 });
  const body = await request.json().catch(() => null);
  if (typeof body?.markdown !== "string") {
    return NextResponse.json({ message: "Передайте Markdown в виде строки" }, { status: 400 });
  }
  const { status, body: result } = await saveObjectAdditional((await params).id, body.markdown, actor);
  return NextResponse.json(result, { status });
}
