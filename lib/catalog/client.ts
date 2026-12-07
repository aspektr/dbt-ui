import type {
  CatalogSummary,
  SearchRequest,
  SearchResponse,
  TableDetails,
} from "@/lib/catalog/types";

function getWebappBasePath(): string {
  if (typeof document === "undefined") return "";
  const meta = document.querySelector(
    'meta[name="onyx-webapp-base-path"]',
  ) as HTMLMetaElement | null;
  const v = (meta?.content ?? "").trim();
  if (v) {
    // Ensure it starts with exactly one leading slash and no trailing slash.
    return `/${v}`.replace(/\/+/g, "/").replace(/\/$/, "");
  }

  // Fallback: in Onyx the app is often mounted under a prefix; for our single-page
  // app this is simply the current pathname (without trailing slash).
  const pathname = window.location.pathname.replace(/\/$/, "");
  if (!pathname || pathname === "/") return "";
  return pathname;
}

function withBasePath(path: string) {
  const basePath = getWebappBasePath();
  if (!basePath) return path;
  return `${basePath}${path}`;
}

async function fetchJson<T>(
  input: RequestInfo,
  init?: RequestInit,
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(input, init);
  } catch (e) {
    const url = typeof input === "string" ? input : "(request)";
    const msg = e instanceof Error ? e.message : String(e);
    throw new Error(`fetch failed: ${url} (${msg})`);
  }
  if (!res.ok) {
    const contentType = res.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      const body = (await res.json().catch(() => null)) as
        | { message?: string; error?: string }
        | null;
      const msg = body?.message || body?.error;
      throw new Error(msg || `HTTP ${res.status}`);
    }

    const text = await res.text().catch(() => "");
    throw new Error((text || `HTTP ${res.status}`).slice(0, 500));
  }
  return (await res.json()) as T;
}

function encodeBase64UrlUtf8(obj: unknown) {
  const json = JSON.stringify(obj);
  const bytes = new TextEncoder().encode(json);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i] as number);
  }
  const b64 = btoa(bin);
  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export async function getSummary(signal?: AbortSignal) {
  return await fetchJson<CatalogSummary>(
    withBasePath("/catalog-api/summary"),
    {
    signal,
    },
  );
}

export async function searchCatalog(body: SearchRequest, signal?: AbortSignal) {
  const url = withBasePath("/catalog-api/search");
  try {
    return await fetchJson<SearchResponse>(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal,
    });
  } catch (e) {
    // Some Onyx deployments reject POST to non-/api paths. We support a GET fallback
    // with the request encoded in the query string.
    const msg = e instanceof Error ? e.message : String(e);
    if (msg.includes("405")) {
      const r = encodeBase64UrlUtf8(body);
      const getUrl = `${url}?r=${encodeURIComponent(r)}`;
      return await fetchJson<SearchResponse>(getUrl, {
        method: "GET",
        signal,
      });
    }
    throw e;
  }
}

export async function exportCatalog(body: SearchRequest) {
  const response = await fetch(withBasePath("/catalog-api/export"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as
      | { message?: string; error?: string }
      | null;
    throw new Error(payload?.message || payload?.error || `HTTP ${response.status}`);
  }

  const disposition = response.headers.get("content-disposition") ?? "";
  const filename = disposition.match(/filename="([^"]+)"/)?.[1] ?? "dbt-catalog.xlsx";
  return { blob: await response.blob(), filename };
}

export async function getTableDetails(
  database: string,
  schema: string,
  table: string,
  signal?: AbortSignal,
) {
  const encoded = [database, schema, table]
    .map((s) => encodeURIComponent(s))
    .join("/");
  return await fetchJson<TableDetails>(
    withBasePath(`/catalog-api/tables/${encoded}`),
    {
      signal,
    },
  );
}
