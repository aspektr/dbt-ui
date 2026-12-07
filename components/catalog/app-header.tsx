import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Database, Plus, Settings } from "lucide-react";
import { SystemLinkButtons } from "./system-link-buttons";

export function AppHeader() {
  return (
    <div className="flex flex-col gap-3 border-b border-border pb-4 md:flex-row md:items-center md:justify-between">
      <Link href="/" className="flex items-center gap-2 font-semibold">
        <Database className="size-5" />
        DBT-UI
      </Link>
      <div className="flex flex-wrap gap-2">
        <SystemLinkButtons />
        <Button asChild variant="outline" size="sm">
          <Link href="/settings/dictionaries"><Settings />Справочники</Link>
        </Button>
        <Button asChild size="sm">
          <Link href="/objects/new"><Plus />Создать объект</Link>
        </Button>
      </div>
    </div>
  );
}
