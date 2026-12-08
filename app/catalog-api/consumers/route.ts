import { authorize } from "@/lib/auth/session";
import { NextResponse } from "next/server";
import { createConsumer, listConsumers } from "@/lib/catalog/repository";

export async function GET(req: Request) {
  try {
    const includeInactive = new URL(req.url).searchParams.get("all") === "true";
    return NextResponse.json(await listConsumers(includeInactive));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: "failed_to_load_consumers", message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const denied = await authorize(req, "editor");
  if (denied) return denied;
  try {
    const body = (await req.json()) as { name: string; type_id: string };
    return NextResponse.json(await createConsumer(body), { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: "failed_to_create_consumer", message }, { status: 400 });
  }
}
