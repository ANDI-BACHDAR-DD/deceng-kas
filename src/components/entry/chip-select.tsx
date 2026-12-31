"use client";

import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

/** A choice that reads like a word in a sentence and opens the picker of the device. */
export function ChipSelect({ label, value, options, onChange, flag = false }: { label: string; value: string; options: readonly { value: string; label: string }[]; onChange: (value: string) => void; flag?: boolean }) {
  return (
    <span className={cn("relative inline-flex min-w-0 max-w-full items-center rounded-lg border bg-raised transition-colors hover:bg-raised-2", flag ? "border-amber/70" : "border-line-strong")}>
      <select aria-label={label} value={value} onChange={(event) => onChange(event.target.value)} className="min-h-8 max-w-full min-w-0 appearance-none truncate rounded-lg bg-transparent py-1 pr-7 pl-2.5 text-note font-semibold text-ink [&_option]:bg-raised">
        {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2 size-3.5 text-muted" aria-hidden="true" />
    </span>
  );
}
