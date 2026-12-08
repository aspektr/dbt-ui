import { authorize } from "@/lib/auth/session";
import { NextResponse } from "next/server";
import { updateDictionaryValue } from "@/lib/catalog/repository";

export async function PATCH(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const denied = await authorize(req, "editor");
  if (denied) return denied;
  try {
    const { id } = await ctx.params;
    const body = (await req.json()) as { email?: string; label?: string; is_active?: boolean; sort_order?: number };
    return NextResponse.json(await updateDictionaryValue(id, body));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: "failed_to_update_dictionary_value", message }, { status: message === "not_found" ? 404 : 400 });
  }
}
