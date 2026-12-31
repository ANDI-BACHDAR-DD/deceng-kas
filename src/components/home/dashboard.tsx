"use client";

import Link from "next/link";
import { useMemo } from "react";
import { DueRow } from "@/components/bills/due-row";
import { QuickEntry } from "@/components/entry/quick-entry";
import { DayList } from "@/components/transactions/list";
import { CategoryIcon } from "@/components/ui/category-icon";
import { Meter } from "@/components/ui/meter";
import { Money } from "@/components/ui/money";
import { Outline } from "@/components/ui/outline";
import { useBooks, useDay } from "@/hooks/use-books";
import { nextDue } from "@/lib/money/bills";
import { envelopes, type Level } from "@/lib/money/envelopes";
import { newestFirst } from "@/lib/money/ledger";
import { CATEGORY_NAMES } from "@/lib/money/names";
import type { Books } from "@/lib/money/types";
import { HOME_FIELD } from "@/stores/entry";
import { useKas } from "@/stores/kas";
import { DemoNote, Setup } from "./demo-note";
import { SafeCard } from "./safe-card";
import { WalletStack } from "./wallet-stack";

const more = "rounded text-note font-semibold text-indigo-ink hover:underline";
export const TONES = { GOOD: "mint", NEAR: "amber", FULL: "coral" } as const satisfies Record<Level, string>;

function Coming({ books, today }: { books: Books; today: string }) {
  const next = books.bills.map((bill) => nextDue(bill, books.transactions, today)).filter((due) => due !== null).sort((a, b) => a.day.localeCompare(b.day)).slice(0, 3);
  return (
    <section aria-labelledby="mendekat">
      <div className="flex items-baseline justify-between"><h2 id="mendekat" className="text-lg font-semibold tracking-[-0.02em]">Tagihan berikutnya</h2><Link href="/subscriptions" className={more}>Semua tagihan</Link></div>
      {next.length > 0 ? <ul className="mt-1 divide-y">{next.map((due) => <DueRow key={`${due.bill.id}${due.day}`} due={due} today={today} />)}</ul> : <p className="mt-2 text-body text-muted">Belum ada tagihan rutin. Catat internet, listrik, dan langganan supaya jatah harian sudah memperhitungkannya.</p>}
    </section>
  );
}

function Pots({ books, today }: { books: Books; today: string }) {
  const rows = envelopes(books, today).filter((row) => row.limit !== null).sort((a, b) => b.spent / b.limit! - a.spent / a.limit!).slice(0, 4);
  return (
    <section aria-labelledby="pos">
      <div className="flex items-baseline justify-between"><h2 id="pos" className="text-lg font-semibold tracking-[-0.02em]">Paling dekat batas</h2><Link href="/budgets" className={more}>Semua anggaran</Link></div>
      {rows.length > 0 ? (
        <ul className="mt-3 space-y-4">{rows.map((row) => <li key={row.category} className="flex items-center gap-3"><CategoryIcon category={row.category} /><div className="min-w-0 flex-1"><p className="flex justify-between gap-3 text-note"><span className="truncate font-semibold">{CATEGORY_NAMES[row.category]}</span><span className="shrink-0 text-muted">{row.left >= 0 ? "sisa" : "lewat"} <Money amount={Math.abs(row.left)} /></span></p><Meter share={row.spent / row.limit!} tone={TONES[row.level]} className="mt-2" label={`${CATEGORY_NAMES[row.category]}, terpakai ${Math.round((row.spent / row.limit!) * 100)} persen`} /></div></li>)}</ul>
      ) : <p className="mt-2 text-body text-muted">Belum ada anggaran. Dengan batas per kategori, jatah harian jadi lebih tepat.</p>}
    </section>
  );
}

export function Dashboard() {
  useBooks();
  const { books, phase, space, stored } = useKas();
  const today = useDay();
  const recent = useMemo(() => books.transactions.filter((row) => row.day <= today).sort(newestFirst).slice(0, 9), [books.transactions, today]);
  if (phase === "loading") return <Outline title="Jatah aman hari ini" />;
  return (
    <div className="space-y-6 pt-2 lg:space-y-7 lg:pt-0">
      <QuickEntry id={HOME_FIELD} />
      {space === "demo" ? <DemoNote /> : <Setup books={books} />}
      {stored ? null : <p role="alert" className="rounded-2xl bg-amber/12 px-4 py-3 text-body font-medium text-amber-ink">Browser ini menolak menyimpan data, mungkin karena jendela penyamaran. Catatan hilang begitu halaman ditutup.</p>}
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-7 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] xl:gap-9">
        <SafeCard books={books} today={today} />
        <WalletStack books={books} />
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-x-9 gap-y-10 pt-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <section aria-labelledby="terbaru" className="max-xl:order-2">
          <div className="mb-3 flex items-baseline justify-between"><h2 id="terbaru" className="text-lg font-semibold tracking-[-0.02em]">Transaksi terbaru</h2><Link href="/transactions" className={more}>Semua transaksi</Link></div>
          {recent.length > 0 ? <DayList rows={recent} wallets={books.wallets} today={today} /> : <p className="text-body text-muted">Belum ada catatan. Ketik pengeluaran pertama Anda di kolom paling atas.</p>}
        </section>
        <div className="space-y-10"><Coming books={books} today={today} /><Pots books={books} today={today} /></div>
      </div>
    </div>
  );
}
