"use client";

import { create } from "zustand";

/** Whether the quick entry is open over the page. The start page has it in view all the time and only wants the cursor. */
export const useEntry = create<{ open: boolean; setOpen: (open: boolean) => void }>((set) => ({ open: false, setOpen: (open) => set({ open }) }));
/** The field on the start page, when it is there. */
export const HOME_FIELD = "catat-cepat";
export function startEntry(): void {
  const field = document.getElementById(HOME_FIELD);
  if (!field) return useEntry.getState().setOpen(true);
  field.focus();
  field.scrollIntoView({ block: "center", behavior: "smooth" });
}
