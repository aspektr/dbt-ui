import { authorize, authorizedAccount } from "@/lib/auth/session";
import { ReviewError } from "@/lib/catalog/reviews";
import { NextResponse } from "next/server";
import type { CatalogObjectInput } from "@/lib/catalog/editor-types";
import { deleteCatalogObject, getCatalogObject, updateCatalogObject } from "@/lib/catalog/repository";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const object = await getCatalogObject(id);
  return object
    ? NextResponse.json(object)
    : NextResponse.json({ error: "not_found" }, { status: 404 });
}

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const actor = await authorizedAccount(req, "editor");
  if (actor instanceof NextResponse) return actor;
  try {
    const { id } = await ctx.params;
    const version = req.headers.get("X-Review-Version");
    return NextResponse.json(await updateCatalogObject(id, (await req.json()) as CatalogObjectInput, actor, version === null ? undefined : Number(version)));
  } catch (error) {
    if (error instanceof ReviewError) return NextResponse.json({ message: error.message }, { status: error.status });
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: "failed_to_update_object", message }, { status: message === "not_found" ? 404 : 400 });
  }
}

export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const denied = await authorize(req, "editor");
  if (denied) return denied;
  try {
    const { id } = await ctx.params;
    return NextResponse.json(await deleteCatalogObject(id));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json(
      { error: "failed_to_delete_object", message },
      { status: message === "not_found" ? 404 : 500 },
    );
  }
}
