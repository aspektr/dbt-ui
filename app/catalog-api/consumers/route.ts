import { FrozenDirectoryError } from "@/lib/catalog/dictionary-modes-repository";
import { authorizedAccount } from "@/lib/auth/session";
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
  const user = await authorizedAccount(req, "editor");
  if (user instanceof NextResponse) return user;
  try {
    const body = (await req.json()) as { name: string; type_id: string };
    return NextResponse.json(await createConsumer(body, user), { status: 201 });
  } catch (error) {
    if (error instanceof FrozenDirectoryError) return NextResponse.json({ message: error.message }, { status: 403 });
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: "failed_to_create_consumer", message }, { status: 400 });
  }
}
