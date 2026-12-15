import type { ReferenceTimezones } from "./reference-timezones";
import type { DirectoryKey, DirectoryModes } from "./dictionary-modes";
import { withBasePath } from "@/lib/catalog/client";
import type {
  CatalogObjectInput,
  CatalogObjectRecord,
  ConsumerDirectoryValue,
  DictionaryCategory,
  DictionaryValue,
} from "@/lib/catalog/editor-types";

export type DictionaryMap = Record<DictionaryCategory, DictionaryValue[]>;
import type { SystemLink, SystemLinkCode } from "./system-links";

export function getSystemLinks() {
  return request<SystemLink[]>("/catalog-api/links", { cache: "no-store" });
}

export function patchSystemLink(code: SystemLinkCode, url: string | null) {
  return request<SystemLink>(`/catalog-api/links/${code}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url }),
  });
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(withBasePath(url), init);
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(body?.message || body?.error || `HTTP ${response.status}`);
  }
  return body as T;
}

export function getReferenceTimezones() {
  return request<ReferenceTimezones>("/catalog-api/settings/reference-timezones", { cache: "no-store" });
}

export function saveReferenceTimezones(value: ReferenceTimezones) {
  return request<ReferenceTimezones>("/catalog-api/settings/reference-timezones", {
    method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(value),
  });
}

export function getDirectoryModes() {
  return request<DirectoryModes>("/catalog-api/settings/dictionary-modes", { cache: "no-store" });
}

export function patchDirectoryMode(directory: DirectoryKey, frozen: boolean) {
  return request<{ frozen: boolean }>("/catalog-api/settings/dictionary-modes", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ directory, frozen }),
  });
}

export function getDictionaries(includeInactive = false) {
  return request<DictionaryMap>(`/catalog-api/dictionaries${includeInactive ? "?all=true" : ""}`);
}

export function addDictionaryValue(input: {
  category: DictionaryCategory;
  code: string;
  label: string;
  color?: string | null;
  database_name?: string | null;
  email?: string | null;
  registration_form?: DictionaryValue["registration_form"];
  is_final?: boolean;
  review_roles?: DictionaryValue["review_roles"];
  owner_id?: string | null;
  owner_type?: DictionaryValue["owner_type"];
}) {
  return request<DictionaryValue>("/catalog-api/dictionaries", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

export function patchDictionaryValue(id: string, input: Partial<DictionaryValue>) {
  return request<DictionaryValue>(`/catalog-api/dictionaries/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

export function getConsumers(includeInactive = false) {
  return request<ConsumerDirectoryValue[]>(
    `/catalog-api/consumers${includeInactive ? "?all=true" : ""}`,
  );
}

export function addConsumer(input: { name: string; type_id: string }) {
  return request<ConsumerDirectoryValue>("/catalog-api/consumers", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

export function patchConsumer(
  id: string,
  input: { name?: string; type_id?: string; is_active?: boolean },
) {
  return request<ConsumerDirectoryValue>(`/catalog-api/consumers/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

export function getCatalogObject(id: string) {
  return request<CatalogObjectRecord>(`/catalog-api/objects/${id}`);
}

export function getCatalogObjects() {
  return request<CatalogObjectRecord[]>("/catalog-api/objects");
}

export function saveCatalogObject(input: CatalogObjectInput, id?: string, reviewVersion?: number) {
  return request<CatalogObjectRecord>(id ? `/catalog-api/objects/${id}` : "/catalog-api/objects", {
    method: id ? "PATCH" : "POST",
    headers: { "Content-Type": "application/json", ...(reviewVersion === undefined ? {} : { "X-Review-Version": String(reviewVersion) }) },
    body: JSON.stringify(input),
  });
}

export function copyCatalogObject(id: string, name: string, technicalName: string) {
  return request<{ id: string }>(`/catalog-api/objects/${encodeURIComponent(id)}/copy`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, technical_name: technicalName }),
  });
}

export function deleteCatalogObject(id: string) {
  return request<{ id: string; name: string; technical_name: string; deleted_at: string }>(
    `/catalog-api/objects/${id}`,
    { method: "DELETE" },
  );
}

export function getObjectAdditional(id: string) {
  return request<{ markdown: string; canEdit: boolean }>(`/catalog-api/objects/${encodeURIComponent(id)}/additional`, { cache: "no-store" });
}

export function saveObjectAdditional(id: string, markdown: string) {
  return request<{ markdown: string; updated_at: string; updated_by: string }>(`/catalog-api/objects/${encodeURIComponent(id)}/additional`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ markdown }),
  });
}
