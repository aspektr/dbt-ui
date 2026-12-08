import { NextResponse } from "next/server";
import { beginLogin } from "@/lib/auth/keycloak";
import { appUrl, returnPath } from "@/lib/auth/session";

export async function GET(request: Request) {
  const destination = returnPath(new URL(request.url).searchParams.get("returnTo"));
  try {
    return NextResponse.redirect(await beginLogin(destination));
  } catch {
    const url = appUrl("/login");
    url.searchParams.set("error", "keycloak");
    url.searchParams.set("returnTo", destination);
    return NextResponse.redirect(url);
  }
}
