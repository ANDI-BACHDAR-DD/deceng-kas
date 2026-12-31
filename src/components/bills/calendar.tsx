"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Money } from "@/components/ui/money";
import { dues, urgency } from "@/lib/money/bills";
import { addMonths, dateIn, fullDay, lengthOf, monthName, monthOf } from "@/lib/money/days";
import type { Books } from "@/lib/money/types";
import { cn } from "@/lib/utils";

/** A month at a glance: which days cost something, and which of them are paid. */
export function BillCalendar({ books, today }: { books: Books; today: string }) {
  const [month, setMonth] = useState(monthOf(today));
  const [chosen, setChosen] = useState<string | null>(null);
  const first = `${month}-01`;
  const list = dues(books.bills, books.transactions, first, `${addMonths(month, 1)}-01`);
  const lead = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7;
  const open = list.filter((due) => due.paid === null).reduce((sum, due) => sum + due.bill.amount, 0);
  const shown = chosen && monthOf(chosen) === month ? list.filter((due) => due.day === chosen) : [];
  const go = (step: number) => {
    setMonth(addMonths(month, step));
    setChosen(null);
  };
  return (
    <section aria-label="Kalender tagihan" className="glass rounded-3xl p-4 sm:p-6">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="pl-1 text-lg font-semibold tracking-[-0.02em]" aria-live="polite">{monthName(month)}</h2>
        <div className="flex"><Button variant="ghost" size="sm" aria-label="Bulan sebelumnya" onClick={() => go(-1)}><ChevronLeft /></Button><Button variant="ghost" size="sm" aria-label="Bulan berikutnya" onClick={() => go(1)}><ChevronRight /></Button></div>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center">
        {["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"].map((name) => <span key={name} aria-hidden="true" className="pb-1 text-xs font-medium text-faint">{name}</span>)}
        {Array.from({ length: lead }, (_, at) => <span key={`x${at}`} />)}
        {Array.from({ length: lengthOf(month) }, (_, at) => {
          const day = dateIn(month, at + 1);
          const here = list.filter((due) => due.day === day);
          const waiting = here.filter((due) => due.paid === null);
          const how = waiting.length > 0 ? urgency(day, today) : null;
          const look = cn("relative grid h-10 place-items-center rounded-xl font-mono text-note tabular-nums sm:h-11", day === today && "ring-2 ring-indigo-ink", here.length === 0 ? "text-faint" : waiting.length === 0 ? "bg-mint/14 font-semibold text-mint-ink" : how === "LATE" ? "bg-coral/18 font-semibold text-coral-ink" : how === "SOON" ? "bg-amber/18 font-semibold text-amber-ink" : "bg-raised-2 font-semibold text-ink");
          return here.length === 0 ? <span key={day} className={look}>{at + 1}</span> : <button key={day} type="button" aria-pressed={chosen === day} aria-label={`${fullDay(day)}: ${here.map((due) => `${due.bill.name}${due.paid ? ", sudah dibayar" : ""}`).join("; ")}`} onClick={() => setChosen(chosen === day ? null : day)} className={cn(look, chosen === day && "outline-2 outline-current")}>{at + 1}{here.length > 1 ? <span aria-hidden="true" className="absolute top-0.5 right-1 text-[0.625rem]">{here.length}</span> : null}</button>;
        })}
      </div>
      <div aria-live="polite" className="mt-4 border-t pt-3 text-note">
        {shown.length > 0 ? <ul className="space-y-1.5">{shown.map((due) => <li key={due.bill.id} className="flex justify-between gap-3"><span className="font-semibold">{due.bill.name}{due.paid ? <span className="font-normal text-mint-ink"> sudah dibayar</span> : null}</span><Money amount={due.paid?.amount ?? due.bill.amount} /></li>)}</ul> : list.length === 0 ? <p className="text-muted">Tidak ada tagihan bulan ini.</p> : open > 0 ? <p className="flex justify-between gap-3 text-muted">Belum dibayar bulan ini<Money amount={open} className="font-semibold text-ink" /></p> : <p className="text-mint-ink">Semua tagihan bulan ini sudah dibayar.</p>}
      </div>
    </section>
  );
}
