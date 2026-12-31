"use client";

import { Eye, EyeOff, Moon, Sun } from "lucide-react";
import { setLook, useHidden, useLightTheme } from "@/hooks/use-look";

const look = "grid size-10 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-raised-2 hover:text-ink [&_svg]:size-[1.125rem]";

export function ThemeToggle() {
  const light = useLightTheme();
  return <button type="button" onClick={() => setLook("theme", light ? "dark" : "light")} aria-label={light ? "Pakai tampilan gelap" : "Pakai tampilan terang"} title={light ? "Tampilan gelap" : "Tampilan terang"} className={look}>{light ? <Moon strokeWidth={1.75} /> : <Sun strokeWidth={1.75} />}</button>;
}
export function HideToggle() {
  const hidden = useHidden();
  return <button type="button" aria-pressed={hidden} onClick={() => setLook("hide", hidden ? "off" : "on")} aria-label="Samarkan semua nominal" title={hidden ? "Tampilkan nominal" : "Samarkan nominal"} className={look}>{hidden ? <EyeOff strokeWidth={1.75} /> : <Eye strokeWidth={1.75} />}</button>;
}
