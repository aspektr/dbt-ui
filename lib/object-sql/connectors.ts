import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { sql } from "@/lib/db";
import type { Account } from "@/lib/auth/session";
import type { Connector, Kind } from "./types";

export class InputError extends Error {}
export function field(value: unknown, max: number, optional = false) {
  if (typeof value !== "string" || (!optional && !value.trim()) || value.length > max || value.includes("\0")) {
    throw new InputError("Проверьте заполнение и длину полей.");
  }
  return value;
}

export function validateEndpoint(kind: Kind, value: string) {
  if (kind === "oracle" && /^[a-z\d.-]+:\d{1,5}\/[a-z\d._-]+$/i.test(value)) return value;
  if (kind === "clickhouse" || kind === "kyuubi") {
    const url = URL.parse(value);
    if (url && ["https:", "http:"].includes(url.protocol) && !url.username && !url.password && !url.search && !url.hash) {
      return url.href.replace(/\/$/, "");
    }
  }
  throw new InputError("Проверьте тип базы и формат адреса подключения.");
}

function key() {
  const value = process.env.SQL_CONNECTOR_KEY || "";
  if (!/^[a-f0-9]{64}$/i.test(value)) throw new InputError("Администратору нужно настроить SQL_CONNECTOR_KEY.");
  return Buffer.from(value, "hex");
}

export function encrypt(value: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map(b => b.toString("base64")).join(".");
}

export function decrypt(value: string) {
  const [iv, tag, data] = value.split(".").map(s => Buffer.from(s, "base64"));
  const cipher = createDecipheriv("aes-256-gcm", key(), iv);
  cipher.setAuthTag(tag);
  return Buffer.concat([cipher.update(data), cipher.final()]).toString("utf8");
}

export function listConnectors(user: Account) {
  return sql<Connector[]>`SELECT id,name,kind,endpoint,username FROM sql_connectors
    WHERE issuer=${user.issuer} AND subject=${user.subject} ORDER BY name,id`;
}
