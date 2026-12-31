"use client";

import { motion } from "framer-motion";
import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { BigMoney, Money } from "@/components/ui/money";
import { Meter, type Tone } from "@/components/ui/meter";
import { fullDay, shortDay } from "@/lib/money/days";
import { percent, rupiah } from "@/lib/money/format";
import { safeToSpend, strip, type Safe, type Status } from "@/lib/money/safe";
import type { Books } from "@/lib/money/types";
import { cn, SPRING } from "@/lib/utils";

const LOOK: Record<Status, { word: string; tone: Tone; chip: string }> = {
  ON_TRACK: { word: "Aman", tone: "mint", chip: "bg-mint/14 text-mint-ink" },
  CAUTION: { word: "Pelan-pelan", tone: "amber", chip: "bg-amber/14 text-amber-ink" },
  OVERSPENT: { word: "Lewat jatah", tone: "coral", chip: "bg-coral/14 text-coral-ink" },
};

/** One pill for each day until the next salary: how much the past days took, and how many are still to come. */
function Days({ books, today, safe }: { books: Books; today: string; safe: Safe }) {
  const days = strip(books, today);
  const top = Math.max(safe.allowance, safe.even, ...days.map((day) => day.spent)) || 1;
  const measure = safe.even || safe.allowance;
  return (
    <figure className="mt-6">
      <div role="img" aria-label={`Belanja harian sejak ${shortDay(safe.cycle.start)}. Masih ${safe.daysLeft} hari sampai gajian.`} className="flex h-16 items-end gap-[3px] sm:gap-1">
        {days.map(({ day, when, spent }) => (
          <span key={day} title={when === "FUTURE" ? fullDay(day) : `${fullDay(day)}: ${rupiah(spent)}`} className={cn("relative h-full min-w-0 flex-1 overflow-hidden rounded-full", when === "FUTURE" ? "bg-raised-2/45" : "bg-raised-2", when === "TODAY" && "ring-2 ring-indigo-ink ring-offset-2 ring-offset-[var(--raised)]")}>
            {spent > 0 ? <motion.span initial={false} animate={{ height: `${Math.max(9, (spent / top) * 100)}%` }} transition={SPRING} className={cn("absolute inset-x-0 bottom-0 rounded-full", spent > measure * 1.5 ? "bg-coral" : spent > measure ? "bg-amber" : "bg-mint")} /> : null}
          </span>
        ))}
      </div>
      <figcaption className="mt-2.5 flex justify-between gap-4 text-note text-faint"><span>Gajian {shortDay(safe.cycle.start)}</span><span className="text-right">{safe.daysLeft === 1 ? "Besok gajian" : `${safe.daysLeft} hari menuju ${shortDay(safe.cycle.next)}`}</span></figcaption>
    </figure>
  );
}

function Sum({ safe }: { safe: Safe }) {
  const byBudget = safe.limitedBy === "BUDGET";
  const row = "flex items-baseline justify-between gap-4 py-2";
  return (
    <dl className="divide-y text-note [&_dt]:text-muted">
      <div className={row}><dt>{byBudget ? "Sisa anggaran sejak gajian" : "Saldo untuk sehari-hari"}</dt><dd><Money amount={(byBudget ? safe.budget - safe.spent : safe.cash) + safe.spentToday} /></dd></div>
      <div className={row}><dt>Dikurangi tagihan yang belum dibayar</dt><dd><Money amount={-safe.billsOpen} /></dd></div>
      <div className={row}><dt>Dibagi hari sampai gajian</dt><dd className="font-mono tabular-nums">÷ {safe.daysLeft}</dd></div>
      <div className={cn(row, "font-semibold")}><dt className="text-ink!">Jatah untuk hari ini</dt><dd><Money amount={safe.allowance} /></dd></div>
      <p className="pt-3 text-faint">{byBudget ? "Sisa anggaran dihitung sebelum belanja hari ini. Tabungan tidak ikut dihitung." : safe.budget === 0 ? "Anggaran belum diatur, jadi yang dibagi saldo dompet sehari-hari. Tabungan tidak ikut dihitung." : "Saldo dompet lebih kecil dari sisa anggaran, jadi saldo yang dipakai."}</p>
    </dl>
  );
}

export function SafeCard({ books, today }: { books: Books; today: string }) {
  const [open, setOpen] = useState(false);
  const safe = safeToSpend(books, today);
  const look = LOOK[safe.status];
  const share = safe.allowance > 0 ? safe.spentToday / safe.allowance : safe.spentToday > 0 ? 1 : 0;
  const over = safe.left < 0;
  // Somebody who has filled in nothing yet has not overspent either.
  const blank = safe.budget === 0 && safe.cash === 0 && safe.spent === 0 && safe.billsOpen === 0;
  return (
    <section aria-labelledby="jatah" className="glass rounded-3xl p-5 sm:p-7">
      <div className="flex items-center justify-between gap-3">
        <h1 id="jatah" className="text-body font-semibold">Jatah aman hari ini</h1>
        {blank ? null : <span className={cn("rounded-full px-3 py-1 text-note font-bold", look.chip)}>{look.word}</span>}
      </div>
      <p className="mt-4"><BigMoney amount={over ? -safe.left : safe.left} className="text-[clamp(2.5rem,11.5vw,4.25rem)] leading-none" /></p>
      <p className="mt-2.5 text-body text-muted">{blank ? "Isi saldo dompet dulu, nanti jatah hariannya muncul di sini." : over ? (safe.allowance === 0 && safe.spentToday === 0 ? "kurang untuk tagihan dan belanja sampai gajian" : "melewati jatah hari ini") : "masih boleh dibelanjakan hari ini"}</p>

      <Meter share={share} tone={look.tone} className="mt-6 h-3.5" label={`${percent(safe.spentToday, safe.allowance)} persen jatah hari ini terpakai`} />
      <p className="mt-2.5 flex flex-wrap justify-between gap-x-4 gap-y-1 text-note text-muted"><span>Terpakai <Money amount={safe.spentToday} className="text-ink" /></span><span>dari <Money amount={safe.allowance} className="text-ink" /></span></p>
      <Days books={books} today={today} safe={safe} />

      <div className="mt-5 border-t pt-4">
        {safe.tomorrow !== null ? <p className="text-body text-pretty">Kalau hari ini cukup sampai di sini, jatah besok <b className={cn("font-semibold", safe.tomorrow > safe.allowance ? "text-mint-ink" : safe.tomorrow < safe.allowance ? "text-coral-ink" : "")}>{safe.tomorrow > safe.allowance ? "naik jadi" : safe.tomorrow < safe.allowance ? "turun jadi" : "tetap"} <Money amount={safe.tomorrow} /></b>.</p> : <p className="text-body">Besok gajian, lalu hitungannya mulai lagi dari awal.</p>}
        <button type="button" aria-expanded={open} onClick={() => setOpen((old) => !old)} className="mt-2 flex min-h-9 items-center gap-1.5 rounded-lg text-note font-semibold text-indigo-ink">Cara menghitungnya<ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} aria-hidden="true" /></button>
        {open ? <Sum safe={safe} /> : null}
      </div>
    </section>
  );
}
