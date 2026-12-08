"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import type { CatalogObjectInput, ConsumerDirectoryValue } from "@/lib/catalog/editor-types";
import type { DictionaryMap } from "@/lib/catalog/editor-client";
import { importModel, readModels } from "@/lib/catalog/yaml-import";

type Models = ReturnType<typeof readModels>;

export function YamlImport({ raw, dictionaries, consumers, dirty, disabled, onApply }: {
  raw: boolean;
  dictionaries: DictionaryMap;
  consumers: ConsumerDirectoryValue[];
  dirty: boolean;
  disabled: boolean;
  onApply: (draft: CatalogObjectInput) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);
  const [choices, setChoices] = useState<Models>([]);
  const [selected, setSelected] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState<{ name: string; warnings: string[] } | null>(null);
  // The form can change while File.text() is pending.
  const current = useRef({ dirty, disabled });
  useLayoutEffect(() => { current.current = { dirty, disabled }; }, [dirty, disabled]);

  useLayoutEffect(() => () => { current.current.disabled = true; }, []);

  function apply(model: Models[number]) {
    setError("");
    try {
      const { form, warnings } = importModel(model, dictionaries, consumers, raw);
      if (current.current.disabled) return;
      if (current.current.dirty && !window.confirm("Заменить текущие значения формы данными из YAML?")) return;
      onApply(form);
      setChoices([]);
      setNotice({ name: model.name, warnings });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Не удалось прочитать модель.");
    }
  }

  async function load(file: File) {
    setError("");
    setChoices([]);
    setSelected("");
    setReading(true);
    try {
      if (!/\.ya?ml$/i.test(file.name)) throw new Error("Выберите файл .yml или .yaml.");
      const models = readModels(await file.text(), raw);
      if (models.length === 1) apply(models[0]);
      else setChoices(models);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Не удалось прочитать YAML.");
    } finally {
      setReading(false);
    }
  }

  return (
    <div className="space-y-3">
      <input hidden type="file" accept=".yml,.yaml" ref={input} onChange={event => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (file) void load(file);
      }} />
      <Button type="button" variant="outline" disabled={reading || disabled} onClick={() => input.current?.click()}>
        <Upload />{reading ? "Чтение файла…" : "Загрузить YAML"}
      </Button>
      {choices.length > 0 && (
        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor="yaml-model">{raw ? "Таблица источника" : "Модель из YAML"}</label>
          <select className="rounded-md border bg-background p-2" id="yaml-model" value={selected}
            onChange={event => setSelected(event.target.value)}>
            <option value="" disabled>Выберите объект</option>
            {choices.map((model, index) => <option key={index} value={index}>{raw ? String(model.source_name) + "." : ""}{model.name}</option>)}
          </select>
          <Button type="button" disabled={selected === "" || disabled} onClick={() => apply(choices[Number(selected)])}>Заполнить форму</Button>
          <Button type="button" variant="ghost" onClick={() => { setChoices([]); setError(""); }}>Отмена</Button>
        </div>
      )}
      {error && <Alert variant="destructive"><AlertTitle>Ошибка импорта YAML</AlertTitle><AlertDescription className="whitespace-pre-wrap">{error}</AlertDescription></Alert>}
      {notice && <div role="status" className="text-sm">
        Данные объекта «{notice.name}» перенесены в форму. Проверьте их перед сохранением.
        {notice.warnings.length > 0 && <details className="mt-2">
          <summary className="cursor-pointer">Предупреждения ({notice.warnings.length})</summary>
          <ul className="mt-1 list-disc space-y-1 pl-5">{notice.warnings.map((message, i) => <li key={i}>{message}</li>)}</ul>
        </details>}
      </div>}
    </div>
  );
}
