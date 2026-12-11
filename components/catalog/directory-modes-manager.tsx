"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { directoryKeys, directoryLabels, type DirectoryKey, type DirectoryModes } from "@/lib/catalog/dictionary-modes";
import { patchDirectoryMode } from "@/lib/catalog/editor-client";
import { AppHeader } from "./app-header";

function DirectoryModeRow({ directory, initial }: { directory: DirectoryKey; initial: boolean }) {
  const [frozen, setFrozen] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  async function change(next: boolean) {
    if (next === frozen || saving) return;
    setSaving(true);
    setError("");
    try {
      const saved = await patchDirectoryMode(directory, next);
      setFrozen(saved.frozen);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Не удалось сохранить режим");
    } finally {
      setSaving(false);
    }
  }
  return <li className="space-y-2 border-b py-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span>{directoryLabels[directory]}</span>
      <div role="group" aria-label={directoryLabels[directory]} className="flex gap-1">
        {[false, true].map(value => <Button key={String(value)} size="sm" disabled={saving}
          aria-pressed={value === frozen} variant={value === frozen ? "default" : "outline"}
          onClick={() => void change(value)}>{value ? "Замороженный" : "Редактируемый"}</Button>)}
      </div>
    </div>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </li>;
}

export function DirectoryModesManager({ initial }: { initial: DirectoryModes }) {
  return <main className="mx-auto max-w-5xl space-y-6 p-4 md:p-6">
    <AppHeader />
    <h1 className="text-2xl font-semibold">Справочники</h1>
    <ul>{directoryKeys.map(directory => <DirectoryModeRow key={directory}
      directory={directory} initial={Boolean(initial[directory])} />)}</ul>
  </main>;
}
