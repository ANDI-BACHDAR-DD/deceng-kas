"use client";

import { useState, type FormEvent } from "react";
import { AmountField, readField, toField } from "@/components/ui/amount-field";
import { Button } from "@/components/ui/button";
import { Field, Select } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import { SwitchField } from "@/components/ui/switch";
import { useDay } from "@/hooks/use-books";
import { nextDue, yearly } from "@/lib/money/bills";
import { fullDay, shortMonth } from "@/lib/money/days";
import { rupiah } from "@/lib/money/format";
import { CATEGORY_NAMES } from "@/lib/money/names";
import { EXPENSE_CATEGORIES, MOST, type Bill, type ExpenseCategory, type Rhythm } from "@/lib/money/types";
import { useKas } from "@/stores/kas";

const MONTHS = Array.from({ length: 12 }, (_, at) => ({ value: String(at + 1), label: shortMonth(`2026-${String(at + 1).padStart(2, "0")}`) }));

export function BillForm({ bill, onDone }: { bill: Bill | null; onDone: () => void }) {
  const { books, edit } = useKas();
  const today = useDay();
  const wallets = books.wallets.filter((wallet) => !wallet.archived || wallet.id === bill?.wallet_id);
  const [name, setName] = useState(bill?.name ?? "");
  const [amount, setAmount] = useState(bill ? toField(bill.amount) : "");
  const [rhythm, setRhythm] = useState<Rhythm>(bill?.rhythm ?? "MONTH");
  const [date, setDate] = useState(String(bill?.due_date ?? Number(today.slice(8))));
  const [month, setMonth] = useState(String(bill?.due_month ?? Number(today.slice(5, 7))));
  const [category, setCategory] = useState<ExpenseCategory>(bill?.category ?? "BILLS");
  const [wallet, setWallet] = useState(bill?.wallet_id ?? wallets[0]?.id ?? "");
  const [paused, setPaused] = useState(bill?.paused ?? false);
  const [problems, setProblems] = useState<{ name?: string; amount?: string }>({});
  const value = readField(amount);
  const due_date = Number(date);
  const now = new Date().toISOString();
  const row: Bill = { id: bill?.id ?? "new", name: name.trim(), amount: value ?? 0, category, wallet_id: wallet, rhythm, due_date, due_month: rhythm === "YEAR" ? Number(month) : null, starts_on: bill?.starts_on ?? today, paused, created_at: bill?.created_at ?? now, updated_at: now };
  const valid = Number.isInteger(due_date) && due_date >= 1 && due_date <= 31;
  const next = valid && !paused ? nextDue(row, books.transactions, today) : null;

  async function submit(event: FormEvent) {
    event.preventDefault();
    const wrong = { name: name.trim() ? undefined : "Beri nama dulu, misalnya Internet rumah.", amount: !value || value > MOST ? "Isi biayanya, misalnya 350.000 atau 350rb." : undefined };
    setProblems(wrong);
    if (wrong.name || wrong.amount || !valid) return;
    if (await edit([{ table: "bills", put: { ...row, id: bill?.id ?? crypto.randomUUID() } }], bill ? `${row.name} sudah diubah.` : `${row.name} sudah dipantau.`)) onDone();
  }
  return (
    <form onSubmit={(event) => void submit(event)} className="space-y-4">
      <Field label="Nama" value={name} maxLength={60} autoFocus={!bill} placeholder="Internet rumah" problem={problems.name} onChange={(event) => setName(event.target.value)} />
      <AmountField label={rhythm === "MONTH" ? "Biaya sebulan" : "Biaya setahun"} value={amount} onChange={setAmount} problem={problems.amount} hint={value && rhythm === "MONTH" ? `Setahun ${rupiah(yearly(row))}` : undefined} />
      <Segmented label="Berulang setiap" value={rhythm} onChange={setRhythm} options={[{ value: "MONTH", label: "Bulan" }, { value: "YEAR", label: "Tahun" }]} />
      <div className={rhythm === "YEAR" ? "grid grid-cols-2 gap-3" : undefined}>
        <Field label="Jatuh tempo tanggal" type="number" inputMode="numeric" min={1} max={31} required value={date} onChange={(event) => setDate(event.target.value)} className="font-mono" hint={next ? `Berikutnya ${fullDay(next.day)}` : undefined} />
        {rhythm === "YEAR" ? <Select label="Bulan" value={month} options={MONTHS} onChange={(event) => setMonth(event.target.value)} /> : null}
      </div>
      <Select label="Kategori" value={category} options={EXPENSE_CATEGORIES.map((entry) => ({ value: entry, label: CATEGORY_NAMES[entry] }))} onChange={(event) => setCategory(event.target.value as ExpenseCategory)} />
      <Select label="Dibayar dari" value={wallet} options={wallets.map((entry) => ({ value: entry.id, label: entry.name }))} onChange={(event) => setWallet(event.target.value)} />
      {bill ? <SwitchField label="Jeda dulu" hint="Tidak ditagih dan tidak dihitung sampai dinyalakan lagi." checked={paused} onChange={setPaused} /> : null}
      <Button type="submit" variant="primary" size="lg" className="w-full">{bill ? "Simpan" : "Pantau tagihan ini"}</Button>
      {bill ? <Button variant="ghost" className="w-full text-coral-ink" onClick={() => void edit([{ table: "bills", drop: bill.id }], `${bill.name} tidak dipantau lagi. Pembayaran lamanya tetap di riwayat.`).then((done) => done && onDone())}>Hapus tagihan</Button> : null}
    </form>
  );
}
