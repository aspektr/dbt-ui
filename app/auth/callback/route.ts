import { NextResponse } from "next/server";
import { finishLogin } from "@/lib/auth/keycloak";
import { appUrl } from "@/lib/auth/session";

export async function GET(request: Request) {
  try {
    return NextResponse.redirect(await finishLogin(new URL(request.url).search));
  } catch {
    return NextResponse.redirect(appUrl("/login?error=keycloak"));
  }
}
