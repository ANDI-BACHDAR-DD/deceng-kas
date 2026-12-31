"use client";

import { Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { AmountField, readField, toField } from "@/components/ui/amount-field";
import { Button } from "@/components/ui/button";
import { Field, Select } from "@/components/ui/field";
import { Panel } from "@/components/ui/panel";
import { Segmented } from "@/components/ui/segmented";
import { useDay } from "@/hooks/use-books";
import { CATEGORY_NAMES } from "@/lib/money/names";
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, isExpenseCategory, isIncomeCategory, MOST, transactionSchema, type Category, type Transaction } from "@/lib/money/types";
import { useKas } from "@/stores/kas";

function Form({ row, onDone }: { row: Transaction; onDone: () => void }) {
  const { books, edit, removeTransaction } = useKas();
  const today = useDay();
  const [kind, setKind] = useState(row.kind);
  const [amount, setAmount] = useState(toField(row.amount));
  const [note, setNote] = useState(row.note);
  const [category, setCategory] = useState<Category | null>(row.category);
  const [wallet, setWallet] = useState(row.wallet_id);
  const [target, setTarget] = useState(row.to_wallet_id);
  const [day, setDay] = useState(row.day);
  const [problem, setProblem] = useState<string>();
  const wallets = books.wallets.filter((entry) => !entry.archived || entry.id === row.wallet_id || entry.id === row.to_wallet_id).map((entry) => ({ value: entry.id, label: entry.name }));
  const list = kind === "INCOME" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  // A payment of a bill or into a goal keeps its kind, because the bill or the goal counts on it.
  const fixed = row.bill_id !== null || row.kind === "TRANSFER";

  async function submit(event: FormEvent) {
    event.preventDefault();
    const value = readField(amount);
    if (!value || value > MOST) return setProblem("Isi nominalnya, misalnya 28.000 atau 28rb.");
    const next = transactionSchema.safeParse({ ...row, kind, amount: value, note, category: kind === "TRANSFER" ? null : kind === "INCOME" ? (isIncomeCategory(category) ? category : "OTHER_INCOME") : isExpenseCategory(category) ? category : "OTHER", wallet_id: wallet, to_wallet_id: kind === "TRANSFER" ? target : null, day, updated_at: new Date().toISOString() });
    if (!next.success) return setProblem(kind === "TRANSFER" && wallet === target ? "Pilih dua dompet yang berbeda." : "Periksa lagi isinya, terutama tanggalnya.");
    if (await edit([{ table: "transactions", put: next.data }], "Transaksi diubah.")) onDone();
  }
  return (
    <form onSubmit={(event) => void submit(event)} className="space-y-4">
      {fixed ? null : <Segmented label="Arah uang" value={kind} onChange={setKind} options={[{ value: "EXPENSE", label: "Keluar" }, { value: "INCOME", label: "Masuk" }]} />}
      <AmountField label="Nominal" value={amount} onChange={(next) => { setAmount(next); setProblem(undefined); }} />
      <Field label="Catatan" value={note} maxLength={140} onChange={(event) => setNote(event.target.value)} />
      {kind === "TRANSFER" ? null : <Select label="Kategori" value={(list as readonly (Category | null)[]).includes(category) ? category! : list.at(-1)!} options={list.map((value) => ({ value, label: CATEGORY_NAMES[value] }))} onChange={(event) => setCategory(event.target.value as Category)} />}
      <div className={kind === "TRANSFER" ? "grid grid-cols-2 gap-3" : undefined}>
        <Select label={kind === "TRANSFER" ? "Dari" : "Dompet"} value={wallet} options={wallets} onChange={(event) => setWallet(event.target.value)} />
        {kind === "TRANSFER" ? <Select label="Ke" value={target ?? ""} options={wallets} onChange={(event) => setTarget(event.target.value)} /> : null}
      </div>
      <Field label="Tanggal" type="date" value={day} max={day > today ? undefined : today} required onChange={(event) => setDay(event.target.value)} />
      {problem ? <p role="alert" className="text-note font-medium text-coral-ink">{problem}</p> : null}
      <Button type="submit" variant="primary" size="lg" className="w-full">Simpan</Button>
      <Button variant="ghost" className="w-full text-coral-ink" onClick={() => { onDone(); void removeTransaction(row); }}><Trash2 />{row.bill_id ? "Hapus, tagihannya jadi belum dibayar" : "Hapus transaksi"}</Button>
    </form>
  );
}
export function TransactionPanel({ row, onClose }: { row: Transaction | null; onClose: () => void }) {
  // The panel keeps its content while it slides away.
  const [shown, setShown] = useState(row);
  if (row && row !== shown) setShown(row);
  return <Panel open={row !== null} onOpenChange={(open) => !open && onClose()} title={shown?.kind === "TRANSFER" ? "Ubah transfer" : "Ubah transaksi"}>{shown ? <Form key={`${shown.id}:${shown.updated_at}`} row={shown} onDone={onClose} /> : null}</Panel>;
}
