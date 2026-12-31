"use client";

import { CalendarClock, Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { TONES } from "@/components/home/dashboard";
import { AmountField, readField, toField } from "@/components/ui/amount-field";
import { Button } from "@/components/ui/button";
import { CategoryIcon } from "@/components/ui/category-icon";
import { Field } from "@/components/ui/field";
import { Meter } from "@/components/ui/meter";
import { BigMoney, Money } from "@/components/ui/money";
import { Outline } from "@/components/ui/outline";
import { PageTitle } from "@/components/ui/page-title";
import { Panel } from "@/components/ui/panel";
import { useBooks, useDay } from "@/hooks/use-books";
import { cycleOf, shortDay } from "@/lib/money/days";
import { envelopes, level, type Envelope } from "@/lib/money/envelopes";
import { percent, rupiah } from "@/lib/money/format";
import { CATEGORY_NAMES } from "@/lib/money/names";
import { EXPENSE_CATEGORIES, MOST, type ExpenseCategory } from "@/lib/money/types";
import { cn } from "@/lib/utils";
import { useKas } from "@/stores/kas";

const WORDS = { GOOD: "Aman", NEAR: "Hampir habis", FULL: "Habis" } as const;
const INKS = { GOOD: "text-mint-ink", NEAR: "text-amber-ink", FULL: "text-coral-ink" } as const;

function LimitForm({ category, spent, onDone }: { category: ExpenseCategory; spent: number; onDone: () => void }) {
  const { books, edit } = useKas();
  const old = books.budgets.find((budget) => budget.id === category);
  const [amount, setAmount] = useState(old ? toField(old.monthly_limit) : "");
  const [problem, setProblem] = useState<string>();
  async function submit(event: FormEvent) {
    event.preventDefault();
    const value = readField(amount);
    if (!value || value > MOST) return setProblem("Isi batasnya, misalnya 1.500.000 atau 1,5jt.");
    const now = new Date().toISOString();
    if (await edit([{ table: "budgets", put: { id: category, monthly_limit: value, created_at: old?.created_at ?? now, updated_at: now } }], `Batas ${CATEGORY_NAMES[category]} jadi ${rupiah(value)}.`)) onDone();
  }
  return (
    <form onSubmit={(event) => void submit(event)} className="space-y-5">
      <AmountField label="Batas sampai gajian berikutnya" value={amount} autoFocus onChange={(next) => { setAmount(next); setProblem(undefined); }} problem={problem} hint={spent > 0 ? `Sejak gajian sudah terpakai ${rupiah(spent)}.` : undefined} />
      <Button type="submit" variant="primary" size="lg" className="w-full">Simpan</Button>
      {old ? <Button variant="ghost" className="w-full text-coral-ink" onClick={() => void edit([{ table: "budgets", drop: category }], `Batas ${CATEGORY_NAMES[category]} dihapus.`).then((done) => done && onDone())}>Hapus batas ini</Button> : null}
    </form>
  );
}

function PayDate({ onDone }: { onDone: () => void }) {
  const { books, edit } = useKas();
  const plan = books.plan[0];
  const [date, setDate] = useState(String(plan?.pay_date ?? 1));
  async function submit(event: FormEvent) {
    event.preventDefault();
    const pay_date = Number(date);
    if (!Number.isInteger(pay_date) || pay_date < 1 || pay_date > 31) return;
    const now = new Date().toISOString();
    if (await edit([{ table: "plan", put: { id: "plan", pay_date, created_at: plan?.created_at ?? now, updated_at: now } }], `Gajian dicatat setiap tanggal ${pay_date}.`)) onDone();
  }
  return (
    <form onSubmit={(event) => void submit(event)} className="space-y-5">
      <Field label="Gajian setiap tanggal" type="number" inputMode="numeric" min={1} max={31} required value={date} onChange={(event) => setDate(event.target.value)} className="font-mono" hint="Anggaran dan jatah harian dihitung dari gajian ke gajian. Tanggal 31 berarti hari terakhir di bulan yang lebih pendek." />
      <Button type="submit" variant="primary" size="lg" className="w-full">Simpan</Button>
    </form>
  );
}

function EnvelopeRow({ row, onOpen }: { row: Envelope; onOpen: () => void }) {
  const name = CATEGORY_NAMES[row.category];
  return (
    <li>
      <button type="button" onClick={onOpen} className="flex w-full items-center gap-4 rounded-2xl py-4 text-left transition-colors hover:bg-raised/60">
        <CategoryIcon category={row.category} className="size-12 rounded-2xl" />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5"><span className="text-body font-semibold">{name}</span>{row.limit === null ? <span className="text-note text-muted">tanpa batas</span> : <span className={cn("text-note font-semibold", INKS[row.level])}>{WORDS[row.level]}, {percent(row.spent, row.limit)}%</span>}</span>
          {row.limit === null ? null : <Meter share={row.spent / row.limit} tone={TONES[row.level]} className="mt-2.5 h-3" label={`${name}: terpakai ${percent(row.spent, row.limit)} persen`} />}
          <span className="mt-2 flex flex-wrap justify-between gap-x-4 text-note text-muted"><span><Money amount={row.spent} className="text-ink" />{row.limit === null ? " terpakai" : <> dari <Money amount={row.limit} /></>}</span>{row.limit === null ? null : <span>{row.left >= 0 ? "sisa" : "lewat"} <Money amount={Math.abs(row.left)} className={row.left < 0 ? "text-coral-ink" : "text-ink"} /></span>}</span>
        </span>
      </button>
    </li>
  );
}

export function Budgets() {
  useBooks();
  const { books, phase } = useKas();
  const today = useDay();
  const [open, setOpen] = useState<ExpenseCategory | "DATE" | null>(null);
  const [shown, setShown] = useState(open);
  if (open && open !== shown) setShown(open);
  if (phase === "loading") return <Outline title="Anggaran" />;
  const rows = envelopes(books, today);
  const cycle = cycleOf(today, books.plan[0]?.pay_date ?? 1);
  const limits = rows.filter((row) => row.limit !== null);
  const limit = limits.reduce((sum, row) => sum + row.limit!, 0);
  // Spending without an envelope uses up the same money.
  const spent = rows.reduce((sum, row) => sum + row.spent, 0);
  const all = level(spent, limit || 1);
  const free = EXPENSE_CATEGORIES.filter((category) => !rows.some((row) => row.category === category));
  return (
    <>
      <PageTitle title="Anggaran" text={`Dari gajian ${shortDay(cycle.start)} sampai sehari sebelum ${shortDay(cycle.next)}.`}><Button onClick={() => setOpen("DATE")}><CalendarClock />Tanggal gajian</Button></PageTitle>
      {limit > 0 ? (
        <section aria-label="Semua anggaran" className="glass mb-6 rounded-3xl p-5 sm:p-7">
          <p className="text-body text-muted">{limit - spent >= 0 ? "Sisa dari semua batas" : "Lewat dari semua batas"}</p>
          <p className="mt-2"><BigMoney amount={Math.abs(limit - spent)} className="text-[clamp(2.25rem,10vw,3.5rem)] leading-none" /></p>
          <Meter share={spent / limit} tone={TONES[all]} className="mt-6 h-3.5" label={`Terpakai ${percent(spent, limit)} persen`} />
          <p className="mt-2.5 flex flex-wrap justify-between gap-x-4 text-note text-muted"><span>Terpakai <Money amount={spent} className="text-ink" /></span><span>dari <Money amount={limit} className="text-ink" /></span></p>
        </section>
      ) : <p className="mb-6 max-w-[60ch] text-body text-muted">Belum ada batas. Mulai dari satu kategori yang paling sering membengkak, misalnya makan dan ngopi. Sisanya bisa menyusul.</p>}
      {rows.length > 0 ? <ul className="divide-y">{rows.map((row) => <EnvelopeRow key={row.category} row={row} onOpen={() => setOpen(row.category)} />)}</ul> : null}
      {free.length > 0 ? <section className="mt-8"><h2 className="text-lg font-semibold tracking-[-0.02em]">Tambah batas</h2><div className="mt-3 flex flex-wrap gap-2">{free.map((category) => <Button key={category} size="sm" onClick={() => setOpen(category)}><Plus />{CATEGORY_NAMES[category]}</Button>)}</div></section> : null}
      <Panel open={open !== null} onOpenChange={(next) => !next && setOpen(null)} title={shown === "DATE" ? "Tanggal gajian" : shown ? CATEGORY_NAMES[shown] : "Anggaran"}>
        {shown === "DATE" ? <PayDate key={String(open)} onDone={() => setOpen(null)} /> : shown ? <LimitForm key={`${shown}${open}`} category={shown} spent={rows.find((row) => row.category === shown)?.spent ?? 0} onDone={() => setOpen(null)} /> : null}
      </Panel>
    </>
  );
}
