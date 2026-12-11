import { DICTIONARY_CATEGORIES, DICTIONARY_LABELS } from "./editor-types";

export const directoryKeys = [...DICTIONARY_CATEGORIES, "consumers", "links"] as const;
export type DirectoryKey = typeof directoryKeys[number];
export type DirectoryModes = Partial<Record<DirectoryKey, boolean>>;
export const directoryLabels = { ...DICTIONARY_LABELS, consumers: "Потребители", links: "Ссылки" };

export function isDirectoryKey(value: unknown): value is DirectoryKey {
  return directoryKeys.some(key => key === value);
}
