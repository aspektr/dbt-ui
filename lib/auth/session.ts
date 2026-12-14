import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { ensureDatabase, sql } from "@/lib/db";

export type Account = { issuer: string; subject: string; name: string; editor: boolean; verifiedEmail?: string | null };
export const basePath = process.env.ONYX_WEBAPP_BASE_PATH || "";
export const origin = new URL(process.env.SITE_URL || "http://localhost:8003").origin;
export const cookieOptions = {
  path: basePath || "/", httpOnly: true, secure: origin.startsWith("https:"), sameSite: "lax" as const,
};
export const sessionCookie = "dbt_ui_session";
export const randomToken = () => randomBytes(32).toString("base64url");
export const digest = (value: string) => createHash("sha256").update(value).digest("hex");
export const appUrl = (path: string) => new URL(basePath + path, origin);

export function returnPath(value: unknown) {
  return typeof value === "string" && /^\/(?:objects\/new|objects\/[\w-]+\/edit|settings\/dictionaries|profile(?:\/(?:reviews|favorites|questions|connectors|dictionaries|users))?|objects\/[\w-]+\/faq(?:\?ask=1)?)?$/.test(value)
    ? value : "/";
}

export async function account(): Promise<Account | null> {
  const token = (await cookies()).get(sessionCookie)?.value;
  if (!token) return null;
  await ensureDatabase();
  const [user] = await sql<Account[]>`
    SELECT issuer, subject, name, editor, verified_email AS "verifiedEmail" FROM auth_sessions
    WHERE token_hash = ${digest(token)} AND expires_at > now()
  `;
  return user ?? null;
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(sessionCookie)?.value;
  if (token) {
    await ensureDatabase();
    await sql`DELETE FROM auth_sessions WHERE token_hash = ${digest(token)}`;
  }
  jar.set(sessionCookie, "", { ...cookieOptions, maxAge: 0 });
}

export async function startSession(user: Account, lifetime: number) {
  await ensureDatabase();
  await endSession();
  const token = randomToken();
  await sql`DELETE FROM auth_sessions WHERE expires_at <= now()`;
  await sql.begin(async tx => {
    await tx`INSERT INTO auth_sessions (token_hash, issuer, subject, name, editor, verified_email, expires_at)
      VALUES (${digest(token)}, ${user.issuer}, ${user.subject}, ${user.name}, ${user.editor}, ${user.verifiedEmail ?? null},
        now() + ${lifetime} * interval '1 second')`;
    if (user.issuer !== "local") {
      await tx`INSERT INTO keycloak_user_logins (issuer, subject, last_login) VALUES (${user.issuer}, ${user.subject}, now())
        ON CONFLICT (issuer, subject) DO UPDATE SET last_login = greatest(keycloak_user_logins.last_login, excluded.last_login)`;
    }
  });
  (await cookies()).set(sessionCookie, token, { ...cookieOptions, maxAge: lifetime });
}

export function sameOrigin(request: Request) {
  return request.headers.get("origin") === origin;
}

export async function authorizedAccount(request: Request, access: "editor" | "export") {
  const user = await account();
  if (!user) return NextResponse.json({ message: "Требуется вход" }, { status: 401 });
  if (access === "editor" && (!user.editor || !sameOrigin(request))) {
    return NextResponse.json({ message: "Доступ запрещён" }, { status: 403 });
  }
  return user;
}

export async function authorize(request: Request, access: "editor" | "export") {
  const result = await authorizedAccount(request, access);
  return result instanceof NextResponse ? result : null;
}
