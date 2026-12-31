"use client";

import { motion } from "framer-motion";
import { Check, Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Money } from "@/components/ui/money";
import { Outline } from "@/components/ui/outline";
import { PageTitle } from "@/components/ui/page-title";
import { Panel } from "@/components/ui/panel";
import { useBooks, useDay } from "@/hooks/use-books";
import { fullDay, monthName } from "@/lib/money/days";
import { pace, savedFor, type Pace } from "@/lib/money/goals";
import { balances } from "@/lib/money/ledger";
import type { Goal } from "@/lib/money/types";
import { cn, SPRING } from "@/lib/utils";
import { useKas } from "@/stores/kas";
import { FillForm } from "./fill-form";
import { GoalForm } from "./goal-form";
import { GoalIcon } from "./icon";

const RADIUS = 52;
const ROUND = 2 * Math.PI * RADIUS;
function Ring({ goal, percent }: { goal: Goal; percent: number }) {
  return (
    <div role="img" aria-label={`${goal.name}, terkumpul ${percent} persen`} className="relative size-32 shrink-0">
      <svg viewBox="0 0 120 120" className="size-full -rotate-90" aria-hidden="true">
        <circle cx="60" cy="60" r={RADIUS} fill="none" stroke="var(--raised-2)" strokeWidth="11" />
        {percent > 0 ? <motion.circle cx="60" cy="60" r={RADIUS} fill="none" stroke={percent >= 100 ? "#10b981" : "#6366f1"} strokeWidth="11" strokeLinecap="round" strokeDasharray={ROUND} initial={false} animate={{ strokeDashoffset: ROUND * (1 - percent / 100) }} transition={SPRING} /> : null}
      </svg>
      <div className="absolute inset-0 grid place-content-center justify-items-center gap-0.5"><GoalIcon icon={goal.icon} className={cn("size-6", percent >= 100 ? "text-mint-ink" : "text-indigo-ink")} /><span className="font-mono text-lg font-semibold tabular-nums">{percent}%</span></div>
    </div>
  );
}

function PaceText({ goal, plan }: { goal: Goal; plan: Pace }) {
  if (plan.state === "REACHED") return <p className="font-semibold text-mint-ink">Target tercapai. Uangnya siap dipakai.</p>;
  if (plan.state === "LATE") return <p className="text-coral-ink">Tanggalnya sudah lewat, {fullDay(goal.target_day!)}. Geser tanggalnya, atau lanjut menabung tanpa batas waktu.</p>;
  return (
    <>
      {plan.monthly ? <p>Sisihkan <Money amount={plan.monthly} className="font-semibold text-ink" /> per bulan supaya cukup pada {fullDay(goal.target_day!)}.</p> : null}
      {plan.recent !== null ? (
        <p>Belakangan ini Anda menabung <Money amount={plan.recent} className="text-ink" /> per bulan. {plan.state === "ON_TIME" ? <span className="font-semibold text-mint-ink">Cukup untuk sampai tepat waktu.</span> : plan.state === "BEHIND" ? <span className="font-semibold text-amber-ink">Kalau begini terus, baru penuh sekitar {monthName(plan.arrives!)}.</span> : plan.arrives ? <>Dengan laju itu penuh sekitar {monthName(plan.arrives)}.</> : null}</p>
      ) : plan.monthly ? null : <p>Belum ada tanggal dan belum ada riwayat menabung, jadi lajunya belum bisa dihitung.</p>}
    </>
  );
}

export function Goals() {
  useBooks();
  const { books, phase, edit } = useKas();
  const today = useDay();
  const [open, setOpen] = useState<{ kind: "NEW" } | { kind: "EDIT" | "FILL"; goal: Goal } | null>(null);
  const [shown, setShown] = useState(open);
  if (open && open !== shown) setShown(open);
  if (phase === "loading") return <Outline title="Target tabungan" />;
  const active = books.goals.filter((goal) => !goal.done);
  const done = books.goals.filter((goal) => goal.done);
  const sums = balances(books.wallets, books.transactions);
  // Two goals can't both count on the same money.
  const short = books.wallets.flatMap((wallet) => {
    const promised = active.filter((goal) => goal.wallet_id === wallet.id).reduce((sum, goal) => sum + savedFor(goal, books.transactions), 0);
    const missing = promised - sums.get(wallet.id)!;
    return promised > 0 && missing > 0 ? [{ wallet, missing }] : [];
  });
  const finish = (goal: Goal, value: boolean) => void edit([{ table: "goals", put: { ...goal, done: value, updated_at: new Date().toISOString() } }], value ? `${goal.name} selesai.` : `${goal.name} aktif lagi.`);
  const add = <Button variant="primary" onClick={() => setOpen({ kind: "NEW" })}><Plus />Target baru</Button>;
  return (
    <>
      <PageTitle title="Target tabungan" text="Uang yang disisihkan sedikit demi sedikit untuk sesuatu yang besar.">{active.length > 0 ? add : null}</PageTitle>
      {short.map(({ wallet, missing }) => <p key={wallet.id} role="status" className="mb-6 max-w-[70ch] rounded-2xl bg-amber/12 px-4 py-3 text-body font-medium text-amber-ink">Di {wallet.name} kurang <Money amount={missing} /> dari jumlah yang tercatat untuk target. Mungkin sebagian sudah terpakai.</p>)}
      {active.length === 0 ? <div className="max-w-[58ch] space-y-5"><p className="text-body text-muted">Belum ada target yang berjalan. Dana darurat sebesar enam bulan pengeluaran adalah awal yang baik.</p>{add}</div> : null}
      <ul className="grid grid-cols-[minmax(0,1fr)] gap-5 xl:grid-cols-2">
        {active.map((goal) => {
          const plan = pace(goal, books.transactions, today);
          return (
            <li key={goal.id} className="glass flex flex-col rounded-3xl p-5 sm:p-6">
              <div className="flex items-start gap-5 max-[379px]:flex-col"><Ring goal={goal} percent={plan.percent} /><div className="min-w-0 flex-1"><div className="flex items-start justify-between gap-2"><h2 className="text-lg leading-snug font-semibold tracking-[-0.02em] text-balance">{goal.name}</h2><button type="button" onClick={() => setOpen({ kind: "EDIT", goal })} aria-label={`Ubah ${goal.name}`} className="-mt-1.5 -mr-1.5 grid size-10 shrink-0 place-items-center rounded-full text-muted hover:bg-raised-2 hover:text-ink"><Pencil className="size-4" /></button></div><p className="mt-2 text-[clamp(1.25rem,5.4vw,1.625rem)] leading-tight font-semibold"><Money amount={plan.saved} className="tracking-[-0.03em]" /></p><p className="mt-1 text-note text-muted">dari <Money amount={goal.target_amount} /></p></div></div>
              <div className="mt-5 flex-1 space-y-1.5 text-body text-pretty text-muted"><PaceText goal={goal} plan={plan} /></div>
              <div className="mt-5 flex flex-wrap gap-2">{plan.state === "REACHED" ? <Button variant="mint" onClick={() => finish(goal, true)}><Check />Tandai selesai</Button> : null}<Button variant={plan.state === "REACHED" ? "secondary" : "mint"} onClick={() => setOpen({ kind: "FILL", goal })}><Plus />Isi target</Button></div>
            </li>
          );
        })}
      </ul>
      {done.length > 0 ? <section className="mt-10"><h2 className="text-lg font-semibold tracking-[-0.02em]">Sudah selesai</h2><ul className="mt-2 divide-y">{done.map((goal) => <li key={goal.id} className="flex items-center gap-3 py-3"><GoalIcon icon={goal.icon} className="size-5 text-mint-ink" /><span className="min-w-0 flex-1 truncate text-body font-semibold">{goal.name}</span><Money amount={savedFor(goal, books.transactions)} className="text-note text-muted" /><Button size="sm" onClick={() => finish(goal, false)}>Buka lagi</Button></li>)}</ul></section> : null}
      <Panel open={open !== null} onOpenChange={(next) => !next && setOpen(null)} title={!shown || shown.kind === "NEW" ? "Target baru" : shown.kind === "EDIT" ? "Ubah target" : `Isi ${shown.goal.name}`}>
        {!shown ? null : shown.kind === "FILL" ? <FillForm key={`${shown.goal.id}${books.transactions.length}`} goal={shown.goal} onDone={() => setOpen(null)} /> : <GoalForm key={shown.kind === "EDIT" ? shown.goal.id + shown.goal.updated_at : "new"} goal={shown.kind === "EDIT" ? shown.goal : null} onDone={() => setOpen(null)} />}
      </Panel>
    </>
  );
}
