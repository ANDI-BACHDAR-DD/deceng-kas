"use client";

import { useSyncExternalStore } from "react";

/** The theme and the blurred amounts live as attributes on <html>, where a script sets them before the first paint. */
type Look = "theme" | "hide";
const CANVAS = { light: "#f4f6fb", dark: "#07090e" };

function subscribe(listener: () => void): () => void {
  const observer = new MutationObserver(listener);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "data-hide"] });
  return () => observer.disconnect();
}
const useLook = (look: Look, fallback: string): string => useSyncExternalStore(subscribe, () => document.documentElement.dataset[look] ?? fallback, () => fallback);
export const useLightTheme = (): boolean => useLook("theme", "dark") === "light";
export const useHidden = (): boolean => useLook("hide", "off") === "on";

export function setLook(look: Look, value: string): void {
  const change = () => {
    document.documentElement.dataset[look] = value;
    if (look === "theme") document.querySelector('meta[name="theme-color"]')?.setAttribute("content", value === "light" ? CANVAS.light : CANVAS.dark);
  };
  if (look === "theme" && document.startViewTransition && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) document.startViewTransition(change);
  else change();
  try {
    localStorage.setItem(`deceng-kas-${look}`, value);
  } catch {
    // Private windows may refuse storage. The choice then lasts until the page closes.
  }
}
