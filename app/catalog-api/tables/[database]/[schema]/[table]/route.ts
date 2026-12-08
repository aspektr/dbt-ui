import { NextResponse } from "next/server";
import { snapshotTable } from "@/lib/catalog/snapshot";
import { findCatalogObject, getCatalogObject } from "@/lib/catalog/repository";
import { recordToDetails } from "@/lib/catalog/manual";

export async function GET(
  _req: Request,
  ctx: {
    params: Promise<{ database: string; schema: string; table: string }>;
  },
) {
  try {
    const { database, schema, table } = await ctx.params;
    const id = new URL(_req.url).searchParams.get("objectId");
    const manual = id ? await getCatalogObject(id) : await findCatalogObject(table);
    if (id && !manual) return NextResponse.json({ message: "Объект не найден" }, { status: 404 });
    if (manual) return NextResponse.json(recordToDetails(manual));
    return NextResponse.json(snapshotTable(database, schema, table));
  } catch (e) {
    const message = e instanceof Error ? e.message : "Unknown error";
    return NextResponse.json(
      { error: "failed_to_load_table", message },
      { status: 502 },
    );
  }
}
