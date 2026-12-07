import { CATALOG_BASE_URL } from "@/lib/catalog/constants";

let proxyDispatcher:
  | (import("undici").Dispatcher)
  | undefined = undefined;

function getProxyDispatcher(targetUrl: string) {
  if (proxyDispatcher) return proxyDispatcher;

  // Node.js fetch (undici) does NOT automatically honor HTTP(S)_PROXY.
  // If Onyx provides these env vars, we wire them into undici.
  try {
    const url = new URL(targetUrl);
    const proxyUrl =
      url.protocol === "http:"
        ? process.env.HTTP_PROXY || process.env.http_proxy
        : process.env.HTTPS_PROXY || process.env.https_proxy;

    if (!proxyUrl) return undefined;

    // Lazy import so this file stays compatible with edge-ish contexts.
    // Next route handlers run on Node by default, so undici is available.
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { ProxyAgent } = require("undici") as typeof import("undici");
    proxyDispatcher = new ProxyAgent(proxyUrl);
    return proxyDispatcher;
  } catch {
    return undefined;
  }
}

type FetchOpts = {
  method?: "GET" | "POST";
  body?: unknown;
  signal?: AbortSignal;
};

export async function catalogFetchJson<T>(
  path: "/summary" | "/search" | string,
  opts: FetchOpts = {},
): Promise<T> {
  const url = `${CATALOG_BASE_URL}${path}`;

  const dispatcher = getProxyDispatcher(url);

  const res = await fetch(url, {
    method: opts.method ?? "GET",
    headers:
      opts.body !== undefined
        ? {
            "Content-Type": "application/json",
          }
        : undefined,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    signal: opts.signal,
    cache: "no-store",
    // undici-specific option supported by Node's fetch
    ...(dispatcher ? { dispatcher } : null),
  });

  if (!res.ok) {
    const contentType = res.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      const body = (await res.json().catch(() => null)) as
        | { error?: string; detail?: string; message?: string }
        | null;
      const msg = body?.detail || body?.message || body?.error;
      throw new Error(`Catalog API ${res.status}: ${msg || "Request failed"}`);
    }

    // Avoid leaking large/HTML bodies into the client; keep it short.
    const text = await res.text().catch(() => "");
    const snippet = text.slice(0, 500);
    throw new Error(`Catalog API ${res.status}: ${snippet}`);
  }

  return (await res.json()) as T;
}
