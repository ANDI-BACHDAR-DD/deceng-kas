"use client";

import { Panel } from "@/components/ui/panel";
import { useEntry } from "@/stores/entry";
import { useKas } from "@/stores/kas";
import { QuickEntry } from "./quick-entry";

/** The same field as on the start page, over any other page. */
export function EntryPanel() {
  const { open, setOpen } = useEntry();
  const ready = useKas((state) => state.phase === "ready");
  return <Panel open={open && ready} onOpenChange={setOpen} title="Catat transaksi" description="Satu kalimat boleh berisi beberapa transaksi."><QuickEntry id="catat-panel" autoFocus onSaved={() => setOpen(false)} /></Panel>;
}
