import { authorizedAccount } from "@/lib/auth/session";
import { NextResponse } from "next/server";
import type { CatalogObjectInput } from "@/lib/catalog/editor-types";
import { createCatalogObject, listCatalogObjects } from "@/lib/catalog/repository";

export async function GET() {
  try {
    return NextResponse.json(await listCatalogObjects());
  } catch (error) {
    return NextResponse.json(
      { error: "failed_to_load_objects", message: error instanceof Error ? error.message : "Unknown error" },
      { status: 500 },
    );
  }
}

export async function POST(req: Request) {
  const actor = await authorizedAccount(req, "editor");
  if (actor instanceof NextResponse) return actor;
  try {
    const input = (await req.json()) as CatalogObjectInput;
    return NextResponse.json(await createCatalogObject(input, actor), { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: "failed_to_create_object", message }, { status: 400 });
  }
}
