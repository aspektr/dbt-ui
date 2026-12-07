import { NextResponse } from "next/server";
import { listSystemLinks } from "@/lib/catalog/system-links-repository";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json(await listSystemLinks(), { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ message: "Не удалось загрузить ссылки" }, { status: 500 });
  }
}
