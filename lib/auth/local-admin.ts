import type { Account } from "./session";

export function isLocalAdmin(user: Account | null) {
  return user?.issuer === "local" && user.subject === "admin";
}
