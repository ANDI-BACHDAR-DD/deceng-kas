"use client";

import { useEffect } from "react";
import { dayOf } from "@/lib/money/days";
import { listenToOtherTabs, useKas } from "@/stores/kas";
import { useNow } from "./use-now";

/** Today, on the clock of this device. It moves on at midnight while the page stays open. */
export const useDay = (): string => dayOf(new Date(useNow()));

/** Reads the books once for all pages, and again when another tab changes them or when the sample turns a day old. */
export function useBooks(): void {
  const { load, loadedOn, space } = useKas();
  const today = useDay();
  useEffect(() => {
    if (loadedOn === null || (space === "demo" && today > loadedOn)) void load();
  }, [load, loadedOn, space, today]);
  useEffect(listenToOtherTabs, []);
}
