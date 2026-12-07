"use client";

import { useEffect, useRef, useState } from "react";
import { Input } from "@/components/ui/input";

export function CommaSeparatedInput({
  values,
  placeholder,
  onChange,
}: {
  values: string[];
  placeholder: string;
  onChange: (values: string[]) => void;
}) {
  const normalized = values.join(", ");
  const [draft, setDraft] = useState(normalized);
  const lastCommitted = useRef(normalized);

  useEffect(() => {
    if (normalized === lastCommitted.current) return;
    lastCommitted.current = normalized;
    setDraft(normalized);
  }, [normalized]);

  return (
    <Input
      placeholder={placeholder}
      value={draft}
      onChange={(event) => {
        const nextDraft = event.target.value;
        const nextValues = nextDraft
          .split(",")
          .map((value) => value.trim())
          .filter(Boolean);
        setDraft(nextDraft);
        lastCommitted.current = nextValues.join(", ");
        onChange(nextValues);
      }}
    />
  );
}
