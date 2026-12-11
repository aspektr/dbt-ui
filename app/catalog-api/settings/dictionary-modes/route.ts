import { NextResponse } from "next/server";
import { account, authorizedAccount } from "@/lib/auth/session";
import { isLocalAdmin } from "@/lib/auth/local-admin";
import { isDirectoryKey } from "@/lib/catalog/dictionary-modes";
import { getDirectoryModes, setDirectoryMode } from "@/lib/catalog/dictionary-modes-repository";

export async function GET() {
  const user = await account();
  if (!user?.editor) return NextResponse.json({ message: "Требуется роль редактора" }, { status: user ? 403 : 401 });
  return NextResponse.json(await getDirectoryModes());
}

export async function PATCH(req: Request) {
  const user = await authorizedAccount(req, "editor");
  if (user instanceof NextResponse) return user;
  if (!isLocalAdmin(user)) return NextResponse.json({ message: "Требуется локальный администратор" }, { status: 403 });
  const body = await req.json().catch(() => null);
  if (!isDirectoryKey(body?.directory) || typeof body.frozen !== "boolean") {
    return NextResponse.json({ message: "Некорректный справочник или режим" }, { status: 400 });
  }
  await setDirectoryMode(body.directory, body.frozen);
  return NextResponse.json({ frozen: body.frozen });
}
