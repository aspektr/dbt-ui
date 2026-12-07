"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { getSystemLinks, patchSystemLink } from "@/lib/catalog/editor-client";
import type { SystemLink, SystemLinkCode } from "@/lib/catalog/system-links";

type LinksContext = {
  links: SystemLink[] | null;
  error: string | null;
  reload: () => Promise<void>;
  save: (code: SystemLinkCode, url: string) => Promise<void>;
};
const Context = createContext<LinksContext | null>(null);

export function SystemLinksProvider({ children }: { children: React.ReactNode }) {
  const [links, setLinks] = useState<SystemLink[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(async () => {
    setError(null);
    try {
      setLinks(await getSystemLinks());
    } catch {
      setLinks(null);
      setError("Не удалось загрузить ссылки");
    }
  }, []);
  useEffect(() => { void reload(); }, [reload]);

  async function save(code: SystemLinkCode, url: string) {
    const updated = await patchSystemLink(code, url);
    setLinks((current) => current?.map((link) => link.code === code ? updated : link) ?? null);
  }

  return <Context.Provider value={{ links, error, reload, save }}>{children}</Context.Provider>;
}

export function useSystemLinks() {
  const context = useContext(Context);
  if (!context) throw new Error("SystemLinksProvider is required");
  return context;
}
