import { FrozenDirectoryError } from "@/lib/catalog/dictionary-modes-repository";
import { authorizedAccount } from "@/lib/auth/session";
import { NextResponse } from "next/server";
import {
  createDictionaryValue,
  listDictionaryValues,
} from "@/lib/catalog/repository";
import {
  DICTIONARY_CATEGORIES,
  type DictionaryCategory,
} from "@/lib/catalog/editor-types";

export async function GET(req: Request) {
  try {
    const includeInactive = new URL(req.url).searchParams.get("all") === "true";
    const values = await listDictionaryValues(includeInactive);
    const grouped = Object.fromEntries(
      DICTIONARY_CATEGORIES.map((category) => [
        category,
        values.filter((value) => value.category === category),
      ]),
    );
    return NextResponse.json(grouped);
  } catch (error) {
    return NextResponse.json(
      { error: "failed_to_load_dictionaries", message: error instanceof Error ? error.message : "Unknown error" },
      { status: 500 },
    );
  }
}

export async function POST(req: Request) {
  const user = await authorizedAccount(req, "editor");
  if (user instanceof NextResponse) return user;
  try {
    const body = (await req.json()) as { color?: string | null; email?: string; category: DictionaryCategory; code: string; label: string };
    if (!DICTIONARY_CATEGORIES.includes(body.category)) {
      return NextResponse.json({ error: "invalid_category" }, { status: 400 });
    }
    return NextResponse.json(await createDictionaryValue(body, user), { status: 201 });
  } catch (error) {
    if (error instanceof FrozenDirectoryError) return NextResponse.json({ message: error.message }, { status: 403 });
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: "failed_to_create_dictionary_value", message }, { status: 400 });
  }
}
