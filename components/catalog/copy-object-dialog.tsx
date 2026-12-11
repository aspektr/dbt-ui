"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { copyCatalogObject } from "@/lib/catalog/editor-client";

export function CopyObjectDialog({ objectId }: { objectId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const data = new FormData(event.currentTarget);
    setSaving(true);
    setError("");
    try {
      const copy = await copyCatalogObject(objectId, String(data.get("name")), String(data.get("technical_name")));
      router.push(`/objects/${encodeURIComponent(copy.id)}/edit`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Не удалось создать копию");
      setSaving(false);
    }
  }

  return <Dialog open={open} onOpenChange={next => {
    if (saving) return;
    setError("");
    setOpen(next);
  }}>
    <DialogTrigger asChild><Button variant="outline"><Copy />Создать копию</Button></DialogTrigger>
    <DialogContent showCloseButton={!saving}>
      <DialogHeader>
        <DialogTitle>Создать копию объекта</DialogTitle>
        <DialogDescription>Копия сохранённой карточки откроется для редактирования. FAQ, SQL и «Дополнительно» будут пустыми.</DialogDescription>
      </DialogHeader>
      <form className="grid gap-4" onSubmit={submit}>
        <div className="grid gap-2"><Label htmlFor="copy-name">Название</Label>
          <Input id="copy-name" name="name" required pattern=".*\S.*" disabled={saving} /></div>
        <div className="grid gap-2"><Label htmlFor="copy-dbt">Техническое имя dbt</Label>
          <Input id="copy-dbt" name="technical_name" required pattern="[a-z][a-z0-9_]*" disabled={saving} aria-describedby="copy-dbt-format" />
          <p id="copy-dbt-format" className="text-sm text-muted-foreground">Начните со строчной латинской буквы. Далее допустимы строчные буквы, цифры и знак подчёркивания.</p></div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <DialogFooter>
          <DialogClose asChild><Button type="button" variant="outline" disabled={saving}>Отмена</Button></DialogClose>
          <Button type="submit" disabled={saving}>{saving ? "Создание…" : "Создать копию"}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}
