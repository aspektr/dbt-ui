import { NextResponse } from "next/server";
import { authorizedAccount } from "@/lib/auth/session";
import { copyCatalogObject } from "@/lib/catalog/repository";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const actor = await authorizedAccount(req, "editor");
  if (actor instanceof NextResponse) return actor;
  const body = await req.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const technicalName = typeof body?.technical_name === "string" ? body.technical_name.trim() : "";
  if (!name || !/^[a-z][a-z0-9_]*$/.test(technicalName)) {
    return NextResponse.json({ message: "Введите название и корректное техническое имя dbt" }, { status: 400 });
  }
  const { id } = await ctx.params;
  const result = await copyCatalogObject(id, name, technicalName, actor);
  return NextResponse.json(result.body, { status: result.status });
}
