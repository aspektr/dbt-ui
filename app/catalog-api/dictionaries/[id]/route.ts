import { FrozenDirectoryError } from "@/lib/catalog/dictionary-modes-repository";
import { authorizedAccount } from "@/lib/auth/session";
import { NextResponse } from "next/server";
import { updateDictionaryValue } from "@/lib/catalog/repository";

export async function PATCH(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const user = await authorizedAccount(req, "editor");
  if (user instanceof NextResponse) return user;
  try {
    const { id } = await ctx.params;
    const body = (await req.json()) as { color?: string | null; email?: string; label?: string; is_active?: boolean; sort_order?: number };
    return NextResponse.json(await updateDictionaryValue(id, body, user));
  } catch (error) {
    if (error instanceof FrozenDirectoryError) return NextResponse.json({ message: error.message }, { status: 403 });
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: "failed_to_update_dictionary_value", message }, { status: message === "not_found" ? 404 : 400 });
  }
}
