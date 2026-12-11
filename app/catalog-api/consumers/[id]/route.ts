import { FrozenDirectoryError } from "@/lib/catalog/dictionary-modes-repository";
import { authorizedAccount } from "@/lib/auth/session";
import { NextResponse } from "next/server";
import { updateConsumer } from "@/lib/catalog/repository";

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await authorizedAccount(req, "editor");
  if (user instanceof NextResponse) return user;
  try {
    const { id } = await ctx.params;
    const body = (await req.json()) as { name?: string; type_id?: string; is_active?: boolean };
    return NextResponse.json(await updateConsumer(id, body, user));
  } catch (error) {
    if (error instanceof FrozenDirectoryError) return NextResponse.json({ message: error.message }, { status: 403 });
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json(
      { error: "failed_to_update_consumer", message },
      { status: message === "not_found" ? 404 : 400 },
    );
  }
}
