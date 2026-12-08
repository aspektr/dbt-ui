import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { ensureDatabase, sql } from "@/lib/db";
import { appUrl, digest, returnPath, sameOrigin, startSession } from "@/lib/auth/session";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return new Response(null, { status: 403 });
  const secret = process.env.LOCAL_ADMIN_PASSWORD;
  if (!secret) return new Response(null, { status: 403 });
  const data = await request.formData();
  const destination = returnPath(data.get("returnTo"));
  await ensureDatabase();
  const attempts = await sql`
    INSERT INTO admin_login_limits VALUES (1, 1, now() + interval '1 minute')
    ON CONFLICT (id) DO UPDATE SET
      attempts = CASE WHEN admin_login_limits.resets_at <= now() THEN 1 ELSE admin_login_limits.attempts + 1 END,
      resets_at = CASE WHEN admin_login_limits.resets_at <= now() THEN excluded.resets_at ELSE admin_login_limits.resets_at END
    WHERE admin_login_limits.resets_at <= now() OR admin_login_limits.attempts < 10
    RETURNING id
  `;
  if (!attempts.length) return new Response("Слишком много попыток. Повторите через минуту.", { status: 429 });
  const password = data.get("password");
  if (typeof password !== "string" || !timingSafeEqual(Buffer.from(digest(password)), Buffer.from(digest(secret)))) {
    const url = appUrl("/login");
    url.searchParams.set("error", "credentials");
    url.searchParams.set("returnTo", destination);
    return NextResponse.redirect(url, 303);
  }
  await sql`DELETE FROM admin_login_limits WHERE id = 1`;
  await startSession({ issuer: "local", subject: "admin", name: "admin", editor: true }, 8 * 3600);
  return NextResponse.redirect(appUrl(destination), 303);
}
