"use client";

import { ArrowUp, Mic, ScanLine, Square } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { useDay } from "@/hooks/use-books";
import { useDictation, type Tongue } from "@/hooks/use-dictation";
import { billFor } from "@/lib/money/bills";
import { newestFirst } from "@/lib/money/ledger";
import { parse } from "@/lib/parse/parse";
import { cn } from "@/lib/utils";
import { recall, remember, useKas } from "@/stores/kas";
import { Preview, ready, type Shown } from "./preview";

const EXAMPLES = ["kopi 28rb, bensin 50rb, parkir 2rb tunai", "gajian 7jt ke BCA, bayar listrik 275rb", "topup GoPay 200rb dari BCA", "makan 45rb kemarin"];
const TONGUE_KEY = "deceng-kas-tongue";

/** One line for everything: type it, say it, see at once how it was understood, and save it with one press. */
export function QuickEntry({ id, autoFocus = false, onSaved }: { id?: string; autoFocus?: boolean; onSaved?: () => void }) {
  const { books, lastWallet, add } = useKas();
  const today = useDay();
  const [text, setText] = useState("");
  const [spoken, setSpoken] = useState(false);
  const [tongue, setTongue] = useState<Tongue>(() => (recall(TONGUE_KEY) === "en-US" ? "en-US" : "id-ID"));
  // Corrections by hand. They belong to an entry and not to a place in the sentence, so typing on doesn't move them to another one.
  const [changes, setChanges] = useState<Record<string, Partial<Shown> | null>>({});
  const [busy, setBusy] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const before = useRef("");

  const wallets = useMemo(() => books.wallets.filter((wallet) => !wallet.archived), [books.wallets]);
  const past = useMemo(() => [...books.transactions].sort(newestFirst).slice(0, 600), [books.transactions]);
  const items = useMemo((): Shown[] => {
    if (!text.trim()) return [];
    const fallback = wallets.some((wallet) => wallet.id === lastWallet) ? lastWallet : (wallets.find((wallet) => wallet.kind !== "SAVINGS")?.id ?? wallets[0]?.id ?? null);
    const seen = new Map<string, number>();
    const paid = new Set<string>();
    return parse(text, { wallets, today, fallback, past }).flatMap((item) => {
      const name = `${item.note}|${item.amount}|${item.kind}`;
      const count = (seen.get(name) ?? 0) + 1;
      seen.set(name, count);
      const key = `${name}|${count}`;
      const change = changes[key];
      if (change === null) return [];
      const shown = { ...item, ...change, key };
      const due = shown.kind === "EXPENSE" ? billFor(item.note, books.bills, books.transactions, today) : null;
      // One bill is paid once, also when the sentence names it twice.
      const free = due && !paid.has(due.bill.id) ? due : null;
      if (free) paid.add(free.bill.id);
      return [{ ...shown, due: free }];
    });
  }, [text, wallets, today, lastWallet, past, changes, books.bills, books.transactions]);

  const take = useCallback((heard: string) => {
    setSpoken(true);
    setText([before.current, heard].filter(Boolean).join(", ").slice(0, 600));
  }, []);
  const { supported, listening, problem, start, stop } = useDictation(take);
  useEffect(() => {
    const element = field.current;
    if (!element) return;
    element.style.height = "auto";
    element.style.height = `${Math.min(element.scrollHeight, 176)}px`;
  }, [text]);

  const can = items.length > 0 && items.every(ready) && !busy;
  async function save() {
    if (!can) return;
    stop();
    setBusy(true);
    const done = await add(items.map((item) => ({ kind: item.kind, amount: item.amount, wallet_id: item.wallet_id!, to_wallet_id: item.to_wallet_id, category: item.category, note: item.note, day: item.day, ...(item.due && !item.apart ? { bill_id: item.due.bill.id, bill_due: item.due.day } : {}) })), spoken ? "VOICE" : "TYPED");
    setBusy(false);
    if (!done) return;
    setText("");
    setSpoken(false);
    setChanges({});
    onSaved?.();
  }
  function listen() {
    if (listening) return stop();
    before.current = text.trim();
    start(tongue);
  }
  function speak(next: Tongue) {
    setTongue(next);
    remember(TONGUE_KEY, next);
    if (listening) start(next);
  }
  const round = "relative grid size-11 shrink-0 place-items-center rounded-full transition-colors [&_svg]:size-5";

  return (
    <section aria-label="Catat transaksi" className="glass rounded-[1.75rem] p-2 transition-[border-color] duration-300 focus-within:border-indigo/70">
      <div className="flex items-end gap-1">
        <label className="sr-only" htmlFor={id ?? "catat"}>Tulis pengeluaran atau pemasukan</label>
        <textarea
          ref={field} id={id ?? "catat"} rows={1} value={text} autoFocus={autoFocus} maxLength={600} autoComplete="off" autoCapitalize="none" enterKeyHint="done"
          onChange={(event) => { setText(event.target.value); if (event.target.value === "") { setSpoken(false); setChanges({}); } }}
          onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void save(); } }}
          placeholder={listening ? "Silakan bicara" : "kopi 28rb, bensin 50rb"}
          className="no-scrollbar min-h-11 min-w-0 flex-1 resize-none bg-transparent px-4 py-2.5 text-[1.0625rem] leading-6 font-medium outline-none placeholder:truncate placeholder:font-normal placeholder:text-faint"
        />
        <Link href="/scan" aria-label="Pindai struk" title="Pindai struk" className={cn(round, "text-muted hover:bg-raised-2 hover:text-ink", text && "max-sm:hidden")}><ScanLine strokeWidth={1.9} /></Link>
        {supported ? (
          <button type="button" onClick={listen} aria-pressed={listening} aria-label={listening ? "Berhenti mendengarkan" : "Catat dengan suara"} title="Catat dengan suara" className={cn(round, listening ? "bg-coral-deep text-white" : "text-muted hover:bg-raised-2 hover:text-ink")}>
            {listening ? <><span aria-hidden="true" className="absolute inset-0 animate-ring rounded-full border-2 border-coral" /><span aria-hidden="true" className="absolute inset-0 animate-ring rounded-full border-2 border-coral [animation-delay:0.6s]" /><Square className="fill-current" strokeWidth={0} /></> : <Mic strokeWidth={1.9} />}
          </button>
        ) : null}
        <button type="button" onClick={() => void save()} disabled={!can} aria-label="Simpan" className={cn(round, "bg-indigo-deep text-white disabled:bg-raised-2 disabled:text-faint")}><ArrowUp strokeWidth={2.4} /></button>
      </div>

      {listening ? (
        <div className="flex flex-wrap items-center gap-2 px-4 pt-1 pb-2 text-note text-muted">
          Mendengarkan
          <span className="flex rounded-lg bg-raised-2 p-0.5">{([["id-ID", "Indonesia"], ["en-US", "English"]] as const).map(([value, name]) => <button key={value} type="button" aria-pressed={tongue === value} onClick={() => speak(value)} className={cn("min-h-8 rounded-md px-2.5 font-semibold", tongue === value ? "bg-raised text-ink" : "text-muted")}>{name}</button>)}</span>
          <span className="basis-full text-faint">Suaranya diubah menjadi teks oleh layanan browser Anda.</span>
        </div>
      ) : null}
      {problem && !listening ? <p role="alert" className="px-4 pt-1 pb-2 text-note font-medium text-amber-ink">{problem}</p> : null}

      {items.length > 0 ? (
        <div className="border-t px-3 pt-1 pb-2 sm:px-4">
          <Preview items={items} wallets={wallets} today={today} onRemove={(key) => setChanges((old) => ({ ...old, [key]: null }))} onChange={(key, change) => setChanges((old) => ({ ...old, [key]: { ...old[key], ...change } }))} />
          <Button variant="primary" size="lg" className="mt-1 mb-1 w-full" disabled={!can} onClick={() => void save()}>{items.length === 1 ? "Simpan" : `Simpan ${items.length} transaksi`}</Button>
        </div>
      ) : text.trim().length > 3 && !listening ? (
        <p className="px-4 pt-1 pb-2 text-note text-muted">Belum ada nominal yang terbaca. Tulis seperti <b className="font-semibold text-ink">kopi 28rb</b>.</p>
      ) : !text && !listening ? (
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto px-2 pt-1 pb-1.5" aria-label="Contoh kalimat">
          {EXAMPLES.map((example) => <button key={example} type="button" onClick={() => { setText(example); field.current?.focus(); }} className="min-h-8 shrink-0 rounded-full border bg-raised/60 px-3 text-note whitespace-nowrap text-muted transition-colors hover:border-line-strong hover:text-ink">{example}</button>)}
        </div>
      ) : null}
    </section>
  );
}
