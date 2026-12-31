"use client";

import { useState, type FormEvent } from "react";
import { AmountField, readField, toField } from "@/components/ui/amount-field";
import { Button } from "@/components/ui/button";
import { Field, Select } from "@/components/ui/field";
import { useDay } from "@/hooks/use-books";
import { addMonths, monthOf } from "@/lib/money/days";
import { rupiah } from "@/lib/money/format";
import { endOfMonth, pace, savedFor } from "@/lib/money/goals";
import { months } from "@/lib/money/ledger";
import { GOAL_ICON_NAMES } from "@/lib/money/names";
import { GOAL_ICONS, MOST, type Books, type Goal } from "@/lib/money/types";
import { cn } from "@/lib/utils";
import { useKas } from "@/stores/kas";
import { GoalIcon } from "./icon";

/** What an average month costs, from the last three full months in which something was written down. Null when there is nothing to go by. */
export function usualMonth(books: Books, today: string): number | null {
  const full = months(books.transactions, addMonths(monthOf(today), -1), 3).filter((month) => month.expense > 0);
  return full.length === 0 ? null : Math.round(full.reduce((sum, month) => sum + month.expense, 0) / full.length);
}

export function GoalForm({ goal, onDone }: { goal: Goal | null; onDone: () => void }) {
  const { books, edit } = useKas();
  const today = useDay();
  const wallets = books.wallets.filter((wallet) => !wallet.archived || wallet.id === goal?.wallet_id);
  const [name, setName] = useState(goal?.name ?? "");
  const [icon, setIcon] = useState<Goal["icon"]>(goal?.icon ?? "star");
  const [target, setTarget] = useState(goal ? toField(goal.target_amount) : "");
  const [saved, setSaved] = useState(toField(goal ? savedFor(goal, books.transactions) : 0));
  const [day, setDay] = useState(goal?.target_day ?? "");
  const [wallet, setWallet] = useState(goal?.wallet_id ?? wallets.find((row) => row.kind === "SAVINGS")?.id ?? wallets[0]?.id ?? "");
  const [problems, setProblems] = useState<{ name?: string; target?: string; saved?: string; day?: string }>({});
  const usual = usualMonth(books, today);
  const value = readField(target);
  const start = readField(saved);
  const put = goal ? savedFor(goal, books.transactions) - goal.saved_before : 0;
  const now = new Date().toISOString();
  const row: Goal = { id: goal?.id ?? "new", name: name.trim(), icon, target_amount: value ?? 1, target_day: day || null, wallet_id: wallet, saved_before: Math.max(0, (start ?? 0) - put), done: goal?.done ?? false, created_at: goal?.created_at ?? now, updated_at: now };
  const plan = value ? pace(row, goal ? books.transactions : [], today) : null;

  function preset(kind: "EMERGENCY" | "ZURICH" | "TRAIL") {
    setProblems({});
    if (kind === "EMERGENCY") {
      setName("Dana darurat 6 bulan");
      setIcon("shield");
      if (usual) setTarget(toField(Math.ceil((usual * 6) / 100_000) * 100_000));
    } else if (kind === "ZURICH") {
      setName("Persiapan studi di Zurich");
      setIcon("plane");
      setDay(endOfMonth(today, 14));
    } else {
      setName("Perlengkapan lari trail");
      setIcon("mountain");
      setDay(endOfMonth(today, 4));
    }
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    const wrong = {
      name: name.trim() ? undefined : "Beri nama dulu, misalnya Laptop baru.", target: !value || value > MOST ? "Isi targetnya, misalnya 12.000.000 atau 12jt." : undefined,
      saved: start === null || start > MOST ? "Isi angkanya, atau 0." : start < put ? `Lewat aplikasi ini sudah terkumpul ${rupiah(put)}. Hapus transaksinya kalau angkanya harus lebih kecil.` : undefined, day: day && day <= today && day !== goal?.target_day ? "Pilih tanggal yang masih akan datang, atau kosongkan." : undefined,
    };
    setProblems(wrong);
    if (Object.values(wrong).some(Boolean)) return;
    if (await edit([{ table: "goals", put: { ...row, id: goal?.id ?? crypto.randomUUID() } }], goal ? `${row.name} sudah diubah.` : `Target ${row.name} dibuat.`)) onDone();
  }
  return (
    <form onSubmit={(event) => void submit(event)} className="space-y-4">
      {goal ? null : <div className="flex flex-wrap gap-1.5" aria-label="Contoh target">{([["EMERGENCY", "Dana darurat 6 bulan"], ["ZURICH", "Studi di Zurich"], ["TRAIL", "Lari trail"]] as const).map(([kind, label]) => <Button key={kind} size="sm" onClick={() => preset(kind)}>{label}</Button>)}</div>}
      <Field label="Nama target" value={name} maxLength={60} problem={problems.name} onChange={(event) => setName(event.target.value)} />
      <AmountField label="Berapa yang dibutuhkan" value={target} onChange={setTarget} problem={problems.target} hint={icon === "shield" && usual ? `Pengeluaran Anda rata-rata ${rupiah(usual)} sebulan. Enam bulan berarti ${rupiah(usual * 6)}.` : undefined} />
      <AmountField label="Sudah terkumpul" value={saved} onChange={setSaved} problem={problems.saved} />
      <Field label="Kapan dibutuhkan" type="date" value={day} min={today} problem={problems.day} onChange={(event) => setDay(event.target.value)} hint={plan?.monthly ? `Sisihkan ${rupiah(plan.monthly)} per bulan, ${plan.months} kali.` : "Boleh kosong kalau tidak ada batas waktunya."} />
      <Select label="Uangnya disimpan di" value={wallet} options={wallets.map((entry) => ({ value: entry.id, label: entry.name }))} onChange={(event) => setWallet(event.target.value)} />
      <fieldset>
        <legend className="mb-2 text-note font-medium text-muted">Gambar</legend>
        <div className="flex flex-wrap gap-2">{GOAL_ICONS.map((entry) => <label key={entry} className="relative"><input type="radio" name="icon" value={entry} checked={icon === entry} onChange={() => setIcon(entry)} aria-label={GOAL_ICON_NAMES[entry]} className="peer absolute inset-0 cursor-pointer opacity-0" /><span className={cn("grid size-11 place-items-center rounded-xl border border-line-strong text-muted peer-checked:border-indigo peer-checked:bg-indigo/16 peer-checked:text-ink peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-indigo-ink")}><GoalIcon icon={entry} className="size-5" /></span></label>)}</div>
      </fieldset>
      <Button type="submit" variant="primary" size="lg" className="w-full">{goal ? "Simpan" : "Buat target"}</Button>
      {goal ? <Button variant="ghost" className="w-full text-coral-ink" onClick={() => void edit([{ table: "goals", drop: goal.id }], `Target ${goal.name} dihapus. Uangnya tetap di dompet.`).then((done) => done && onDone())}>Hapus target</Button> : null}
    </form>
  );
}
