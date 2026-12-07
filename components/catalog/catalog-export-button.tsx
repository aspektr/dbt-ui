"use client";

import { useState } from "react";
import { FileSpreadsheet, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { SearchRequest } from "@/lib/catalog/types";
import { exportCatalog } from "@/lib/catalog/client";

export function CatalogExportButton({
  request,
  disabled,
}: {
  request: SearchRequest;
  disabled: boolean;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function download() {
    setLoading(true);
    setError(null);
    try {
      const { blob, filename } = await exportCatalog(request);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 0);
    } catch (downloadError) {
      setError(downloadError instanceof Error ? downloadError.message : "Не удалось сформировать Excel");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <Button size="sm" variant="outline" onClick={download} disabled={disabled || loading}>
        {loading
          ? <LoaderCircle className="animate-spin" aria-hidden="true" />
          : <FileSpreadsheet aria-hidden="true" />}
        {loading ? "Формирование…" : "Скачать Excel"}
      </Button>
      {error ? <span className="max-w-72 text-right text-xs text-destructive" role="alert">{error}</span> : null}
    </div>
  );
}
