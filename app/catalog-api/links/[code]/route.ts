import { FrozenDirectoryError } from "@/lib/catalog/dictionary-modes-repository";
import { authorizedAccount } from "@/lib/auth/session";
import { NextResponse } from "next/server";
import { isSystemLinkCode, validateLinkInput } from "@/lib/catalog/system-links";
import { updateSystemLink } from "@/lib/catalog/system-links-repository";

export async function PATCH(req: Request, ctx: { params: Promise<{ code: string }> }) {
  const user = await authorizedAccount(req, "editor");
  if (user instanceof NextResponse) return user;
  const { code } = await ctx.params;
  if (!isSystemLinkCode(code)) return NextResponse.json({ message: "Ссылка не найдена" }, { status: 404 });
  let url: string | null;
  try {
    url = validateLinkInput(await req.json());
  } catch (error) {
    return NextResponse.json({ message: error instanceof SyntaxError ? "Некорректный JSON" : (error as Error).message }, { status: 400 });
  }
  try {
    return NextResponse.json(await updateSystemLink(code, url, user));
  } catch (error) {
    if (error instanceof FrozenDirectoryError) return NextResponse.json({ message: error.message }, { status: 403 });
    return NextResponse.json({ message: "Не удалось сохранить ссылку" }, { status: 500 });
  }
}
