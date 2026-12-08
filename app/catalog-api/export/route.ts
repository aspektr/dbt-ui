import { authorize } from "@/lib/auth/session";
import { NextResponse } from "next/server";
import type { SearchRequest } from "@/lib/catalog/types";
import { selectAllCatalog } from "@/lib/catalog/catalog-search";
import { buildCatalogWorkbook } from "@/lib/catalog/excel-export";

export const runtime = "nodejs";

function isSearchRequest(value: unknown): value is SearchRequest {
  if (!value || typeof value !== "object") return false;
  const request = value as Partial<SearchRequest>;
  return typeof request.query === "string"
    && typeof request.filters === "object"
    && request.filters !== null
    && typeof request.sort === "object"
    && request.sort !== null
    && typeof request.page === "object"
    && request.page !== null;
}

export async function POST(request: Request) {
  const denied = await authorize(request, "export");
  if (denied) return denied;
  try {
    const body: unknown = await request.json();
    if (!isSearchRequest(body)) {
      return NextResponse.json(
        { error: "invalid_search_request", message: "Некорректные параметры экспорта" },
        { status: 400 },
      );
    }

    const selection = await selectAllCatalog(body);
    const buffer = await buildCatalogWorkbook(selection);
    const date = new Date().toISOString().slice(0, 10);

    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="dbt-catalog-${date}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Неизвестная ошибка";
    return NextResponse.json(
      { error: "failed_to_export", message },
      { status: 500 },
    );
  }
}
