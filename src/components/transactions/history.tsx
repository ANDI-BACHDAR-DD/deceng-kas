"use client";

import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { useDeferredValue, useMemo, useState } from "react";
import { ChipSelect } from "@/components/entry/chip-select";
import { Button } from "@/components/ui/button";
import { Money } from "@/components/ui/money";
import { Outline } from "@/components/ui/outline";
import { PageTitle } from "@/components/ui/page-title";
import { useBooks, useDay } from "@/hooks/use-books";
import { addMonths, monthName, monthOf } from "@/lib/money/days";
import { flow, newestFirst } from "@/lib/money/ledger";
import { CATEGORY_NAMES } from "@/lib/money/names";
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES } from "@/lib/money/types";
import { useKas } from "@/stores/kas";
import { DayList } from "./list";

const STEP = 120;
/** Every entry of a month, or of all time while somebody searches. */
export function History() {
  useBooks();
  const { books, phase } = useKas();
  const today = useDay();
  const [month, setMonth] = useState(monthOf(today));
  const [search, setSearch] = useState("");
  const [wallet, setWallet] = useState("ALL");
  const [category, setCategory] = useState("ALL");
  const [count, setCount] = useState(STEP);
  const words = useDeferredValue(search).toLowerCase().trim();
  const rows = useMemo(() => {
    const digits = words.replace(/\D/g, "");
    return books.transactions
      .filter((row) => (words ? row.note.toLowerCase().includes(words) || (row.category !== null && CATEGORY_NAMES[row.category].toLowerCase().includes(words)) || (digits.length >= 3 && String(row.amount).includes(digits)) : monthOf(row.day) === month))
      .filter((row) => wallet === "ALL" || row.wallet_id === wallet || row.to_wallet_id === wallet)
      .filter((row) => category === "ALL" || (category === "TRANSFER" ? row.kind === "TRANSFER" : row.category === category))
      .sort(newestFirst);
  }, [books.transactions, words, month, wallet, category]);
  if (phase === "loading") return <Outline title="Riwayat" />;
  const sum = flow(rows);
  const now = monthOf(today);
  const cell = "min-w-0";
  return (
    <>
      <PageTitle title="Riwayat" />
      <div className="mb-6 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 rounded-xl border border-line-strong bg-raised p-0.5" role="group" aria-label="Bulan">
            <Button variant="ghost" size="sm" aria-label="Bulan sebelumnya" onClick={() => { setMonth(addMonths(month, -1)); setCount(STEP); }}><ChevronLeft /></Button>
            <span aria-live="polite" className="min-w-36 text-center text-body font-semibold">{monthName(month)}</span>
            <Button variant="ghost" size="sm" aria-label="Bulan berikutnya" disabled={month >= now} onClick={() => { setMonth(addMonths(month, 1)); setCount(STEP); }}><ChevronRight /></Button>
          </div>
          <label className="relative min-w-52 flex-1 sm:max-w-80"><span className="sr-only">Cari di semua bulan</span><Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden="true" /><input type="search" value={search} onChange={(event) => { setSearch(event.target.value); setCount(STEP); }} placeholder="Cari di semua bulan" className="h-11 w-full rounded-xl border border-line-strong bg-well pr-3 pl-9 text-body outline-none placeholder:text-faint focus:border-indigo focus:outline-2 focus:outline-indigo/40" /></label>
        </div>
        <div className="flex flex-wrap gap-2">
          <ChipSelect label="Saring dompet" value={wallet} onChange={setWallet} options={[{ value: "ALL", label: "Semua dompet" }, ...books.wallets.map((row) => ({ value: row.id, label: row.name }))]} />
          <ChipSelect label="Saring kategori" value={category} onChange={setCategory} options={[{ value: "ALL", label: "Semua kategori" }, { value: "TRANSFER", label: "Transfer" }, ...[...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES].map((value) => ({ value, label: CATEGORY_NAMES[value] }))]} />
        </div>
      </div>
      <dl className="glass mb-8 grid grid-cols-2 gap-x-4 max-[22rem]:grid-cols-1 gap-y-4 rounded-3xl p-5 sm:grid-cols-3 sm:p-6 [&_dd]:mt-1 [&_dd]:text-[clamp(1rem,4.4vw,1.375rem)] [&_dd]:font-semibold [&_dt]:text-note [&_dt]:text-muted">
        <div className={cell}><dt>Masuk</dt><dd><Money amount={sum.income} className="text-mint-ink" /></dd></div>
        <div className={cell}><dt>Keluar</dt><dd><Money amount={sum.expense} /></dd></div>
        <div className={cell}><dt>Selisih</dt><dd><Money amount={sum.income - sum.expense} sign className={sum.income < sum.expense ? "text-coral-ink" : undefined} /></dd></div>
      </dl>
      {rows.length > 0 ? <DayList rows={rows.slice(0, count)} wallets={books.wallets} today={today} /> : <p className="text-body text-muted">{words ? `Tidak ada catatan dengan “${search.trim()}”.` : `Tidak ada catatan di ${monthName(month)}.`}</p>}
      {rows.length > count ? <Button className="mt-6 w-full" onClick={() => setCount(count + STEP)}>Tampilkan {Math.min(STEP, rows.length - count)} lagi</Button> : null}
      {rows.length > 0 ? <p className="mt-6 text-note text-faint">{rows.length} transaksi. Transfer antardompet tidak ikut dijumlahkan.</p> : null}
    </>
  );
}
