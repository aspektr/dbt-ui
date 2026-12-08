export const SYSTEM_LINKS = [
  { code: "dashboard", label: "Дашборд" },
  { code: "repo", label: "Repo" },
  { code: "dbt", label: "DBT" },
  { code: "omd", label: "OMD" },
  { code: "ai_platform", label: "AI Platform" },
] as const;

export type SystemLinkCode = (typeof SYSTEM_LINKS)[number]["code"];
export type SystemLink = { code: SystemLinkCode; url: string | null };

export function isSystemLinkCode(code: string): code is SystemLinkCode {
  return SYSTEM_LINKS.some((link) => link.code === code);
}

export function validateLinkInput(input: unknown): string | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Укажите адрес ссылки");
  const fields = input as Record<string, unknown>;
  if (Object.keys(fields).length !== 1 || !("url" in fields)) throw new Error("Можно изменять только адрес ссылки");
  if (fields.url === null) return null;
  if (typeof fields.url !== "string") throw new Error("Адрес должен быть строкой");
  const url = fields.url.trim();
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (!/^https?:\/\//i.test(url) || !["http:", "https:"].includes(parsed.protocol) || !parsed.hostname) throw new Error();
  } catch {
    throw new Error("Введите полный адрес с http:// или https://");
  }
  return url;
}
