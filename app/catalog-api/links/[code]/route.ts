import { authorize } from "@/lib/auth/session";
import { NextResponse } from "next/server";
import { isSystemLinkCode, validateLinkInput } from "@/lib/catalog/system-links";
import { updateSystemLink } from "@/lib/catalog/system-links-repository";

export async function PATCH(req: Request, ctx: { params: Promise<{ code: string }> }) {
  const denied = await authorize(req, "editor");
  if (denied) return denied;
  const { code } = await ctx.params;
  if (!isSystemLinkCode(code)) return NextResponse.json({ message: "Ссылка не найдена" }, { status: 404 });
  let url: string | null;
  try {
    url = validateLinkInput(await req.json());
  } catch (error) {
    return NextResponse.json({ message: error instanceof SyntaxError ? "Некорректный JSON" : (error as Error).message }, { status: 400 });
  }
  try {
    return NextResponse.json(await updateSystemLink(code, url));
  } catch {
    return NextResponse.json({ message: "Не удалось сохранить ссылку" }, { status: 500 });
  }
}
