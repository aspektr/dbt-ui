"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SYSTEM_LINKS, type SystemLinkCode } from "@/lib/catalog/system-links";
import { useSystemLinks } from "./system-links-provider";

function LinkEditor({ code, label, url }: { code: SystemLinkCode; label: string; url: string | null }) {
  const { save } = useSystemLinks();
  const [value, setValue] = useState(url ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  return <form className="space-y-2 rounded-lg border border-border p-3" onSubmit={async (event) => {
    event.preventDefault();
    setSaving(true); setError(null); setSaved(false);
    try { await save(code, value); setValue(value.trim()); setSaved(true); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Не удалось сохранить ссылку"); }
    finally { setSaving(false); }
  }}>
    <div className="grid gap-3 md:grid-cols-[8rem_1fr_auto] md:items-center">
      <div><Label htmlFor={`link-${code}`}>{label}</Label><p className="text-xs text-muted-foreground">Системное</p></div>
      <Input id={`link-${code}`} type="url" placeholder="https://..." value={value} disabled={saving} onChange={(event) => { setValue(event.target.value); setSaved(false); setError(null); }} aria-invalid={Boolean(error)} aria-describedby={error ? `link-error-${code}` : undefined} />
      <Button type="submit" disabled={saving || value === (url ?? "")}>{saving ? "Сохранение…" : "Сохранить"}</Button>
    </div>
    {error ? <p id={`link-error-${code}`} role="alert" className="text-sm text-destructive">{error}</p> : null}
    {saved ? <p role="status" className="text-sm text-muted-foreground">Сохранено</p> : null}
  </form>;
}

export function SystemLinksManager() {
  const { links, error } = useSystemLinks();
  return <Card>
    <CardHeader><CardTitle>Ссылки</CardTitle><CardDescription>Адреса кнопок верхнего меню. Пустой адрес делает кнопку неактивной. Ссылки открываются в новой вкладке.</CardDescription></CardHeader>
    <CardContent className="space-y-3">
      {links ? SYSTEM_LINKS.map(({ code, label }) => <LinkEditor key={code} code={code} label={label} url={links.find((link) => link.code === code)?.url ?? null} />) : <p role="status" className="text-sm text-muted-foreground">{error ?? "Загрузка ссылок…"}</p>}
    </CardContent>
  </Card>;
}
