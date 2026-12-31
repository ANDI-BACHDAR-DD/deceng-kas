"use client";

import { BellRing, Plus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { CategoryIcon } from "@/components/ui/category-icon";
import { Meter } from "@/components/ui/meter";
import { BigMoney, Money } from "@/components/ui/money";
import { Outline } from "@/components/ui/outline";
import { PageTitle } from "@/components/ui/page-title";
import { Panel } from "@/components/ui/panel";
import { useBooks, useDay } from "@/hooks/use-books";
import { nextDue, urgency, yearly, yearlyTotal } from "@/lib/money/bills";
import { sayDue, shortDay } from "@/lib/money/days";
import { percent, rupiah } from "@/lib/money/format";
import type { Bill } from "@/lib/money/types";
import { useKas } from "@/stores/kas";
import { BillForm } from "./bill-form";
import { BillCalendar } from "./calendar";
import { DueRow } from "./due-row";

export function Subscriptions() {
  useBooks();
  const { books, phase } = useKas();
  const today = useDay();
  const [open, setOpen] = useState<Bill | "NEW" | null>(null);
  const [shown, setShown] = useState(open);
  if (open && open !== shown) setShown(open);
  if (phase === "loading") return <Outline title="Tagihan dan langganan" />;
  const active = books.bills.filter((bill) => !bill.paused).sort((a, b) => yearly(b) - yearly(a));
  const paused = books.bills.filter((bill) => bill.paused);
  const total = yearlyTotal(books.bills);
  const waiting = active.map((bill) => nextDue(bill, books.transactions, today)).filter((due) => due !== null).sort((a, b) => a.day.localeCompare(b.day));
  const urgent = waiting.filter((due) => urgency(due.day, today) !== "LATER");
  const later = waiting.filter((due) => urgency(due.day, today) === "LATER");
  const add = <Button variant="primary" onClick={() => setOpen("NEW")}><Plus />Tambah tagihan</Button>;
  return (
    <>
      <PageTitle title="Tagihan dan langganan" text="Yang ditagih terus-menerus, dan berapa jadinya dalam setahun.">{books.bills.length > 0 ? add : null}</PageTitle>
      {books.bills.length === 0 ? (
        <div className="max-w-[58ch] space-y-5"><p className="text-body text-muted">Belum ada yang dipantau. Mulai dari internet, listrik, BPJS, dan langganan aplikasi. Tiga hari sebelum jatuh tempo, tagihannya muncul paling atas, dan jatah harian Anda sudah disisihkan untuknya.</p>{add}</div>
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-8 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] xl:gap-10">
          <div className="space-y-9">
            {urgent.length > 0 ? <section aria-labelledby="segera" className="rounded-3xl border border-amber/45 bg-amber/8 px-4 pt-4 pb-1 sm:px-5"><h2 id="segera" className="flex items-center gap-2 text-body font-semibold text-amber-ink"><BellRing className="size-[1.125rem]" aria-hidden="true" />{urgent.length === 1 ? "Satu tagihan perlu dibayar" : `${urgent.length} tagihan perlu dibayar`}</h2><ul className="divide-y">{urgent.map((due) => <DueRow key={`${due.bill.id}${due.day}`} due={due} today={today} />)}</ul></section> : null}
            <section aria-labelledby="setahun">
              <h2 id="setahun" className="text-body text-muted">Semua langganan dalam setahun</h2>
              <p className="mt-2"><BigMoney amount={total} className="text-[clamp(2.25rem,10vw,3.5rem)] leading-none" /></p>
              <p className="mt-3 text-body text-muted">Sebulan rata-rata <Money amount={Math.round(total / 12)} className="text-ink" />.</p>
              <ul className="mt-5 divide-y border-t">
                {active.map((bill) => {
                  const next = nextDue(bill, books.transactions, today);
                  return (
                    <li key={bill.id}><button type="button" onClick={() => setOpen(bill)} className="flex w-full items-center gap-4 rounded-2xl py-4 text-left transition-colors hover:bg-raised/60">
                      <CategoryIcon category={bill.category} className="size-12 rounded-2xl" />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline justify-between gap-4"><span className="truncate text-body font-semibold">{bill.name}</span><span className="shrink-0 text-body"><Money amount={yearly(bill)} className="font-semibold" /><span className="text-note text-muted">/tahun</span></span></span>
                        <Meter share={yearly(bill) / total} tone="indigo" className="mt-2.5" label={`${percent(yearly(bill), total)} persen dari semua langganan`} />
                        <span className="mt-2 flex flex-wrap justify-between gap-x-4 text-note text-muted"><span>{rupiah(bill.amount)} per {bill.rhythm === "MONTH" ? "bulan" : "tahun"}</span>{next ? <span>{shortDay(next.day)}, {sayDue(next.day, today)}</span> : null}</span>
                      </span>
                    </button></li>
                  );
                })}
                {paused.map((bill) => <li key={bill.id}><button type="button" onClick={() => setOpen(bill)} className="flex w-full items-center justify-between gap-4 rounded-2xl py-4 text-left text-muted hover:bg-raised/60"><span className="truncate text-body font-semibold">{bill.name}</span><span className="text-note">Dijeda</span></button></li>)}
              </ul>
            </section>
          </div>
          <div className="space-y-9">
            <BillCalendar books={books} today={today} />
            {later.length > 0 ? <section aria-labelledby="nanti"><h2 id="nanti" className="text-lg font-semibold tracking-[-0.02em]">Setelah itu</h2><ul className="mt-1 divide-y">{later.map((due) => <DueRow key={`${due.bill.id}${due.day}`} due={due} today={today} />)}</ul></section> : null}
          </div>
        </div>
      )}
      <Panel open={open !== null} onOpenChange={(next) => !next && setOpen(null)} title={shown === "NEW" || shown === null ? "Tagihan baru" : shown.name}>{shown ? <BillForm key={shown === "NEW" ? "new" : `${shown.id}${shown.updated_at}`} bill={shown === "NEW" ? null : shown} onDone={() => setOpen(null)} /> : null}</Panel>
    </>
  );
}
