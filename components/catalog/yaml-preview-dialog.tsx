"use client";

import { withBasePath } from "@/lib/catalog/client";
import { Fragment, useEffect, useRef, useState } from "react";
import { Check, Copy, Download, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

type YamlPreviewDialogProps = {
  objectId: string;
  technicalName: string;
};

function findCommentStart(value: string) {
  let quote: "'" | '"' | null = null;

  for (let index = 0; index < value.length; index += 1) {
    const character = value[index];
    if (character === "\\" && quote === '"') {
      index += 1;
      continue;
    }
    if (character === "'" || character === '"') {
      quote = quote === character ? null : quote ?? character;
      continue;
    }
    if (character === "#" && quote === null) return index;
  }

  return -1;
}

function scalarClassName(value: string) {
  const trimmed = value.trim();
  if (/^(?:true|false|null|~)$/i.test(trimmed) || /^[-+]?\d+(?:\.\d+)?$/.test(trimmed)) {
    return "text-chart-3";
  }
  if (trimmed.startsWith("|") || trimmed.startsWith(">")) return "text-chart-4";
  return "text-chart-2";
}

function YamlLine({ line }: { line: string }) {
  const commentStart = findCommentStart(line);
  const source = commentStart === -1 ? line : line.slice(0, commentStart);
  const comment = commentStart === -1 ? "" : line.slice(commentStart);
  const keyMatch = source.match(/^(\s*)(-\s+)?([^:\n]+?)(:)(.*)$/);
  const listMatch = source.match(/^(\s*)(-\s+)(.*)$/);

  if (keyMatch) {
    const [, indentation, marker = "", key, separator, value] = keyMatch;
    return (
      <>
        {indentation}
        {marker ? <span className="text-muted-foreground">{marker}</span> : null}
        <span className="text-primary">{key}</span>
        <span className="text-muted-foreground">{separator}</span>
        {value ? <span className={scalarClassName(value)}>{value}</span> : null}
        {comment ? <span className="text-muted-foreground">{comment}</span> : null}
      </>
    );
  }

  if (listMatch) {
    const [, indentation, marker, value] = listMatch;
    return (
      <>
        {indentation}
        <span className="text-muted-foreground">{marker}</span>
        <span className={scalarClassName(value)}>{value}</span>
        {comment ? <span className="text-muted-foreground">{comment}</span> : null}
      </>
    );
  }

  return (
    <>
      <span className={scalarClassName(source)}>{source}</span>
      {comment ? <span className="text-muted-foreground">{comment}</span> : null}
    </>
  );
}

async function responseError(response: Response) {
  const fallback = `Не удалось загрузить YAML (HTTP ${response.status})`;
  try {
    const payload = (await response.json()) as { message?: unknown };
    return typeof payload.message === "string" ? payload.message : fallback;
  } catch {
    return fallback;
  }
}

export function YamlPreviewDialog({ objectId, technicalName }: YamlPreviewDialogProps) {
  const [open, setOpen] = useState(false);
  const [yaml, setYaml] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "failed">("idle");
  const [reloadKey, setReloadKey] = useState(0);
  const copyResetTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (copyResetTimeout.current) clearTimeout(copyResetTimeout.current);
  }, []);

  useEffect(() => {
    if (!open) return;

    const controller = new AbortController();
    setYaml(null);
    setError(null);

    fetch(withBasePath(`/catalog-api/objects/${objectId}/yaml`), { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error(await responseError(response));
        return response.text();
      })
      .then(setYaml)
      .catch((fetchError: unknown) => {
        if (controller.signal.aborted) return;
        setError(fetchError instanceof Error ? fetchError.message : "Не удалось загрузить YAML");
      });

    return () => controller.abort();
  }, [objectId, open, reloadKey]);

  function downloadYaml() {
    if (yaml === null) return;
    const url = URL.createObjectURL(new Blob([yaml], { type: "application/yaml;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${technicalName}.yml`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  async function copyYaml() {
    if (yaml === null) return;
    try {
      await navigator.clipboard.writeText(yaml);
      setCopyStatus("copied");
    } catch {
      setCopyStatus("failed");
    }
    if (copyResetTimeout.current) clearTimeout(copyResetTimeout.current);
    copyResetTimeout.current = setTimeout(() => setCopyStatus("idle"), 2000);
  }

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      setYaml(null);
      setError(null);
      setCopyStatus("idle");
    }
    setOpen(nextOpen);
  }

  const lines = yaml?.split("\n") ?? [];

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">YAML preview</Button>
      </DialogTrigger>
      <DialogContent className="flex h-[min(80vh,52rem)] max-w-[calc(100%-2rem)] flex-col gap-4 sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle>Preview YAML</DialogTitle>
          <DialogDescription>
            Валидированный dbt YAML для объекта {technicalName}.
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-auto rounded-md border border-border bg-card">
          {error ? (
            <div className="flex h-full min-h-48 flex-col items-center justify-center gap-3 p-6 text-center">
              <div>
                <div className="font-medium">Не удалось загрузить YAML</div>
                <div className="mt-1 max-w-xl text-sm text-muted-foreground break-words">{error}</div>
              </div>
              <Button variant="outline" onClick={() => setReloadKey((key) => key + 1)}>
                Повторить
              </Button>
            </div>
          ) : yaml === null ? (
            <div className="flex h-full min-h-48 items-center justify-center gap-2 text-muted-foreground">
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
              <span>Генерация и проверка YAML…</span>
            </div>
          ) : (
            <pre className="min-w-max p-4 font-mono text-xs leading-5 sm:text-sm" aria-label="YAML preview">
              <code>
                {lines.map((line, index) => (
                  <Fragment key={index}>
                    <span className="inline-block w-10 select-none pr-4 text-right text-muted-foreground" aria-hidden="true">
                      {index + 1}
                    </span>
                    <YamlLine line={line} />
                    {index < lines.length - 1 ? "\n" : null}
                  </Fragment>
                ))}
              </code>
            </pre>
          )}
        </div>

        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Отмена</Button>
          </DialogClose>
          <Button variant="outline" onClick={copyYaml} disabled={yaml === null || error !== null}>
            {copyStatus === "copied" ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
            {copyStatus === "copied"
              ? "Скопировано"
              : copyStatus === "failed"
                ? "Не удалось"
                : "Копировать"}
          </Button>
          <Button onClick={downloadYaml} disabled={yaml === null || error !== null}>
            <Download aria-hidden="true" />
            Скачать
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
