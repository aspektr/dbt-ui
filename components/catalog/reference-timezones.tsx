"use client";

import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { saveReferenceTimezones } from "@/lib/catalog/editor-client";
import type { ReferenceTimezones } from "@/lib/catalog/reference-timezones";

export function TimezoneField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const list = useId();
  const [zones, setZones] = useState<string[]>([]);
  return <label className="grid gap-2 text-sm leading-none font-medium">{label}
    <Input list={list} value={value} autoComplete="off" placeholder="Europe/Berlin"
      onFocus={() => { if (!zones.length) setZones(["UTC", ...Intl.supportedValuesOf("timeZone")]); }}
      onChange={event => onChange(event.target.value)} />
    <datalist id={list}>{zones.map(zone => <option key={zone} value={zone} />)}</datalist>
  </label>;
}

export function ReferenceTimezoneSettings({ initial }: { initial: ReferenceTimezones }) {
  const [zones, setZones] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState("");
  return <form id="reference-timezones" className="space-y-4 rounded-md border p-4" onSubmit={async event => {
    event.preventDefault();
    setSaving(true);
    setStatus("");
    try {
      setZones(await saveReferenceTimezones(zones));
      setStatus("Часовые пояса сохранены.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Ошибка сохранения");
    } finally { setSaving(false); }
  }}>
    <h2 className="text-lg font-semibold">Часовые пояса референсов</h2>
    <p className="text-sm text-muted-foreground">Эти пояса подставляются при первом заполнении расписания или времени готовности. Редактор может выбрать другой пояс в карточке.</p>
    <fieldset disabled={saving} className="grid gap-4 sm:grid-cols-2">
      <TimezoneField label="Периодичность загрузки" value={zones.schedule_timezone}
        onChange={schedule_timezone => { setZones({ ...zones, schedule_timezone }); setStatus(""); }} />
      <TimezoneField label="Время готовности источника" value={zones.ready_timezone}
        onChange={ready_timezone => { setZones({ ...zones, ready_timezone }); setStatus(""); }} />
    </fieldset>
    <Button disabled={saving}>Сохранить часовые пояса</Button>
    {status && <p role="status">{status}</p>}
  </form>;
}
