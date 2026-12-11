"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useProfile } from "./profile";
import { postSql } from "./sql-connectors";

export function SqlLimitForm({initial}: {initial:number}) {
  const {basePath} = useProfile();
  const [value,setValue] = useState(String(initial));
  const [busy,setBusy] = useState(false);
  const [status,setStatus] = useState("");
  return <form className="space-y-2 rounded-md border p-4" onSubmit={async event => {
    event.preventDefault();
    setBusy(true);
    setStatus("");
    try {
      await postSql(basePath + "/catalog-api/settings/sql", {rowLimit:Number(value)});
      setStatus("Лимит сохранён.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Ошибка сохранения.");
    } finally { setBusy(false); }
  }}>
    <label className="grid gap-1">Лимит строк SQL для всех пользователей
      <Input type="number" min={1} max={2147483647} step={1} required disabled={busy} className="max-w-48"
        value={value} onChange={event => {setValue(event.target.value);setStatus("");}} />
    </label>
    <Button size="sm" disabled={busy}>Сохранить лимит</Button>
    {status && <p role="status">{status}</p>}
  </form>;
}
