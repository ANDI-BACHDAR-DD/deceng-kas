"use client";

import { Check, CircleAlert, X } from "lucide-react";
import { useEffect } from "react";
import { useKas } from "@/stores/kas";

/** What just happened, with the way back. It stays longer when there is something to undo. */
export function NoticeBar() {
  const notice = useKas((state) => state.notice);
  const dismiss = useKas((state) => state.dismiss);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(dismiss, notice.undo || notice.tone === "bad" ? 9000 : 4500);
    return () => clearTimeout(timer);
  }, [notice, dismiss]);
  function undo() {
    dismiss();
    notice?.undo?.();
  }
  return (
    <div className="pointer-events-none fixed inset-x-3 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-[60] flex justify-center lg:bottom-5 lg:left-60" role="status" aria-live="polite">
      {notice ? (
        <div key={notice.id} className="glass glass-thick pointer-events-auto flex max-w-[34rem] animate-rise items-center gap-3 rounded-2xl py-2.5 pr-2 pl-4">
          {notice.tone === "good" ? <Check className="size-5 shrink-0 text-mint-ink" strokeWidth={2.25} aria-hidden="true" /> : <CircleAlert className="size-5 shrink-0 text-coral-ink" aria-hidden="true" />}
          <p className="text-body font-medium">{notice.text}</p>
          {notice.undo ? <button type="button" onClick={undo} className="min-h-9 shrink-0 rounded-lg px-2.5 text-body font-semibold text-indigo-ink hover:bg-raised-2">Batalkan</button> : null}
          <button type="button" onClick={dismiss} aria-label="Tutup pesan" className="grid size-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-raised-2 hover:text-ink"><X className="size-4" /></button>
        </div>
      ) : null}
    </div>
  );
}
