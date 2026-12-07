import { NextResponse } from "next/server";
import { snapshotSummary } from "@/lib/catalog/snapshot";
import { listCatalogObjects } from "@/lib/catalog/repository";
import { recordToHit } from "@/lib/catalog/manual";

export async function GET() {
  try {
    const records = await listCatalogObjects();
    return NextResponse.json(snapshotSummary(records.map(recordToHit)));
  } catch (e) {
    const message = e instanceof Error ? e.message : "Unknown error";
    return NextResponse.json(
      { error: "failed_to_load_summary", message },
      { status: 502 },
    );
  }
}
