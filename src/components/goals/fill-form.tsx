"use client";

import { useState, type FormEvent } from "react";
import { AmountField, readField, toField } from "@/components/ui/amount-field";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/field";
import { useDay } from "@/hooks/use-books";
import { rupiah } from "@/lib/money/format";
import { pace, savedFor } from "@/lib/money/goals";
import { balances } from "@/lib/money/ledger";
import { MOST, type Goal } from "@/lib/money/types";
import { useKas } from "@/stores/kas";

/** Moves money into a goal. It stays the owner's money, so it counts as a transfer and not as spending. */
export function FillForm({ goal, onDone }: { goal: Goal; onDone: () => void }) {
  const { books, add } = useKas();
  const today = useDay();
  const plan = pace(goal, books.transactions, today);
  const wallets = books.wallets.filter((wallet) => !wallet.archived);
  const home = books.wallets.find((wallet) => wallet.id === goal.wallet_id);
  const sums = balances(books.wallets, books.transactions);
  const promised = books.goals.filter((row) => row.wallet_id === goal.wallet_id && !row.done).reduce((sum, row) => sum + savedFor(row, books.transactions), 0);
  const free = Math.max(0, (sums.get(goal.wallet_id) ?? 0) - promised);
  const [amount, setAmount] = useState(toField(Math.min(plan.missing, plan.monthly ?? plan.recent ?? 100_000)));
  const [from, setFrom] = useState(wallets.find((wallet) => wallet.id !== goal.wallet_id)?.id ?? goal.wallet_id);
  const [problem, setProblem] = useState<string>();
  const value = readField(amount);
  const inside = from === goal.wallet_id;
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!value || value > MOST) return setProblem("Isi nominalnya, misalnya 500.000 atau 500rb.");
    if (await add([{ kind: "TRANSFER", amount: value, wallet_id: from, to_wallet_id: goal.wallet_id, category: null, note: `Menabung untuk ${goal.name}`.slice(0, 140), day: today, goal_id: goal.id }], "GOAL", `${rupiah(value)} masuk ke ${goal.name}.`)) onDone();
  }
  return (
    <form onSubmit={(event) => void submit(event)} className="space-y-4">
      <AmountField label="Nominal" value={amount} autoFocus onChange={(next) => { setAmount(next); setProblem(undefined); }} problem={problem} hint={plan.missing > 0 ? `Kurang ${rupiah(plan.missing)} lagi sampai penuh.` : "Target ini sudah penuh."} />
      <Select label="Diambil dari" value={from} onChange={(event) => setFrom(event.target.value)} options={wallets.map((wallet) => ({ value: wallet.id, label: `${wallet.name}, ${rupiah(sums.get(wallet.id)!)}` }))}
        hint={inside ? `Uangnya sudah ada di ${home?.name ?? "dompet ini"}, jadi hanya disisihkan. Yang belum milik target mana pun: ${rupiah(free)}.` : `Dipindahkan ke ${home?.name ?? "dompet target"}. Tidak dihitung sebagai pengeluaran.`} />
      <Button type="submit" variant="mint" size="lg" className="w-full">{inside ? "Sisihkan" : "Isi target"}</Button>
    </form>
  );
}
