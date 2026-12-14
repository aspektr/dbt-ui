import * as oidc from "openid-client";
import { cookies } from "next/headers";
import { ensureDatabase, sql } from "@/lib/db";
import { appUrl, cookieOptions, digest, randomToken, startSession } from "./session";

const transactionCookie = "dbt_ui_oidc";

export function hasKeycloak() {
  return Boolean(process.env.KEYCLOAK_ISSUER && process.env.KEYCLOAK_CLIENT_ID && process.env.KEYCLOAK_CLIENT_SECRET);
}

async function configuration() {
  if (!hasKeycloak()) throw new Error("Keycloak is not configured");
  const issuer = new URL(process.env.KEYCLOAK_ISSUER!);
  const execute = [oidc.enableNonRepudiationChecks];
  if (process.env.KEYCLOAK_DEV_HTTP === "true") execute.push(oidc.allowInsecureRequests);
  return oidc.discovery(issuer, process.env.KEYCLOAK_CLIENT_ID!, process.env.KEYCLOAK_CLIENT_SECRET!, undefined, { execute });
}

export async function beginLogin(returnTo: string) {
  const config = await configuration();
  const verifier = oidc.randomPKCECodeVerifier();
  const nonce = oidc.randomNonce();
  const state = oidc.randomState();
  const token = randomToken();
  const url = oidc.buildAuthorizationUrl(config, {
    redirect_uri: appUrl("/auth/callback").href, scope: "openid profile email", state, nonce,
    code_challenge: await oidc.calculatePKCECodeChallenge(verifier), code_challenge_method: "S256",
  });
  await ensureDatabase();
  await sql`DELETE FROM oidc_logins WHERE expires_at <= now()`;
  await sql`INSERT INTO oidc_logins VALUES
    (${digest(token)}, ${verifier}, ${nonce}, ${state}, ${returnTo}, now() + interval '10 minutes')`;
  (await cookies()).set(transactionCookie, token, { ...cookieOptions, maxAge: 600 });
  return url;
}

export async function finishLogin(search: string) {
  const jar = await cookies();
  const token = jar.get(transactionCookie)?.value;
  if (!token) throw new Error("Missing login transaction");
  jar.set(transactionCookie, "", { ...cookieOptions, maxAge: 0 });
  await ensureDatabase();
  const [login] = await sql`DELETE FROM oidc_logins WHERE token_hash = ${digest(token)}
    AND expires_at > now() RETURNING *`;
  if (!login) throw new Error("Expired login transaction");
  const config = await configuration();
  const callback = appUrl("/auth/callback");
  callback.search = search;
  const tokens = await oidc.authorizationCodeGrant(config, callback, {
    pkceCodeVerifier: login.verifier, expectedNonce: login.nonce, expectedState: login.state, idTokenExpected: true,
  });
  const claims = tokens.claims()!;
  const resources = claims.resource_access as Record<string, { roles?: unknown }> | undefined;
  const roles = resources?.[config.clientMetadata().client_id]?.roles;
  const lifetime = Math.min(claims.exp - Math.floor(Date.now() / 1000), 8 * 3600);
  if (lifetime <= 0) throw new Error("Expired identity");
  // The private demo uses display names in catalog authorship, keeping realm logins private.
  const name = process.env.KEYCLOAK_DISPLAY_NAME_ONLY === "true"
    ? (typeof claims.name === "string" && claims.name.trim() || "Пользователь каталога")
    : (typeof claims.preferred_username === "string" ? claims.preferred_username : claims.sub);
  await startSession({
    issuer: claims.iss, subject: claims.sub,
    name,
    verifiedEmail: claims.email_verified === true && typeof claims.email === "string" ? claims.email.trim() : null,
    editor: Array.isArray(roles) && roles.includes("catalog-editor"),
  }, lifetime);
  return appUrl(login.return_to);
}
