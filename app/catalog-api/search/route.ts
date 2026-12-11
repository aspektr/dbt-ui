import { NextResponse } from "next/server";
import type { SearchRequest } from "@/lib/catalog/types";
import { searchAllCatalog } from "@/lib/catalog/catalog-search";

function decodeBase64UrlToUtf8(s: string) {
  const normalized = s.replace(/-/g, "+").replace(/_/g, "/");
  const pad = normalized.length % 4;
  const padded = pad ? normalized + "=".repeat(4 - pad) : normalized;
  return Buffer.from(padded, "base64").toString("utf-8");
}

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const r = url.searchParams.get("r");
    if (!r) {
      return NextResponse.json(
        await searchAllCatalog(
          {
            query: "",
            filters: {
              databases: [],
              schemas: [],
              domains: [],
              owners: [],
              contains_pii: [],
              entities: [],
              processes: [],
              key_indicators: [],
              data_types: [],
              stewards: [],
              layers: [],
              environments: [],
              departments: [],
              statuses: [],
              raw_statuses: [],
              source_systems: [],
              criticalities: [],
              consumers: [],
              row_count: { min: null, max: null },
            },
            sort: { field: "relevance", direction: "desc" },
            page: { limit: 24, offset: 0 },
            include_facets: true,
          },
        ),
      );
    }

    const parsed = JSON.parse(decodeBase64UrlToUtf8(r)) as SearchRequest;
    return NextResponse.json(await searchAllCatalog(parsed), { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Unknown error";
    return NextResponse.json(
      { error: "failed_to_search", message },
      { status: 502 },
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as SearchRequest;
    return NextResponse.json(await searchAllCatalog(body));
  } catch (e) {
    const message = e instanceof Error ? e.message : "Unknown error";
    return NextResponse.json(
      { error: "failed_to_search", message },
      { status: 502 },
    );
  }
}
