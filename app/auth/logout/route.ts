import { NextResponse } from "next/server";
import { appUrl, endSession, sameOrigin } from "@/lib/auth/session";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return new Response(null, { status: 403 });
  await endSession();
  return NextResponse.redirect(appUrl("/"), 303);
}
