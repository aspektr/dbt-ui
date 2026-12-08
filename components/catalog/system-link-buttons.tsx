"use client";

import { LayoutDashboard, GitBranch, Workflow, BookOpen, Cpu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SYSTEM_LINKS } from "@/lib/catalog/system-links";
import { useSystemLinks } from "./system-links-provider";

const icons = { dashboard: LayoutDashboard, repo: GitBranch, dbt: Workflow, omd: BookOpen, ai_platform: Cpu };

export function SystemLinkButtons() {
  const { links, error, reload } = useSystemLinks();
  return <>
    {SYSTEM_LINKS.map(({ code, label }) => {
      const url = links?.find((link) => link.code === code)?.url;
      const Icon = icons[code];
      return url ? (
        <Button key={code} asChild variant="outline" size="sm">
          <a href={url} target="_blank" rel="noopener noreferrer"><Icon />{label}<span className="sr-only"> (в новой вкладке)</span></a>
        </Button>
      ) : <Button key={code} disabled variant="outline" size="sm" title={links ? "Адрес не настроен" : "Ссылки недоступны"}><Icon />{label}</Button>;
    })}
    {error ? <div role="alert" className="flex items-center gap-2 text-sm text-muted-foreground">{error}<Button variant="outline" size="sm" onClick={() => void reload()}>Повторить</Button></div> : null}
  </>;
}
