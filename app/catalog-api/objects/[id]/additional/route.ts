import { NextResponse } from "next/server";
import { account, authorizedAccount } from "@/lib/auth/session";
import { getObjectAdditional, saveObjectAdditional } from "@/lib/catalog/repository";

type Context = { params: Promise<{ id: string }> };

function objectResponse(result: unknown) {
  return result ? NextResponse.json(result)
    : NextResponse.json({ message: "Объект не найден" }, { status: 404 });
}

export async function GET(_request: Request, { params }: Context) {
  const user = await account();
  if (!user?.editor) return NextResponse.json({ message: "Требуются права редактора" }, { status: user ? 403 : 401 });
  return objectResponse(await getObjectAdditional((await params).id));
}

export async function PATCH(request: Request, { params }: Context) {
  const actor = await authorizedAccount(request, "editor");
  if (actor instanceof NextResponse) return actor;
  const body = await request.json().catch(() => null);
  if (typeof body?.markdown !== "string") {
    return NextResponse.json({ message: "Передайте Markdown в виде строки" }, { status: 400 });
  }
  return objectResponse(await saveObjectAdditional((await params).id, body.markdown, actor));
}
