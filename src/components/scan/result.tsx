"use client";

import { Check, CircleAlert, CopyCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { AmountField, readField, toField } from "@/components/ui/amount-field";
import { Button } from "@/components/ui/button";
import { Field, Select } from "@/components/ui/field";
import { Money } from "@/components/ui/money";
import { Segmented } from "@/components/ui/segmented";
import { fullDay, sayDay } from "@/lib/money/days";
import { rupiah } from "@/lib/money/format";
import { CATEGORY_NAMES } from "@/lib/money/names";
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, isExpenseCategory, isIncomeCategory, MOST, type Category } from "@/lib/money/types";
import { twinOf, type ReceiptReading, type Scan } from "@/lib/scan/shape";
import { useKas } from "@/stores/kas";

/** What was read, as a form. Nothing reaches the books before somebody has seen it and pressed the button. */
export function Result({ scan, reading, today }: { scan: Scan; reading: ReceiptReading; today: string }) {
  const { books, add } = useKas();
  const { draft, check, sum, doubts } = scan;
  const wallets = books.wallets.filter((wallet) => !wallet.archived);
  const [kind, setKind] = useState(draft.kind);
  const [amount, setAmount] = useState(draft.amount === null ? "" : toField(draft.amount));
  const [note, setNote] = useState(draft.note);
  const [category, setCategory] = useState<Category>(draft.category);
  const [wallet, setWallet] = useState(draft.wallet_id ?? wallets[0]?.id ?? "");
  const [day, setDay] = useState(draft.day);
  const [problem, setProblem] = useState<string>();
  const [saved, setSaved] = useState(false);
  const list = kind === "INCOME" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  const chosen: Category = kind === "INCOME" ? (isIncomeCategory(category) ? category : "OTHER_INCOME") : isExpenseCategory(category) ? category : "OTHER";
  const value = readField(amount);
  const twin = saved ? null : twinOf({ kind, amount: value, note, category: chosen, wallet_id: wallet, day }, books.transactions);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!value || value > MOST) return setProblem("Isi totalnya dulu.");
    if (await add([{ kind, amount: value, wallet_id: wallet, to_wallet_id: null, category: chosen, note: note.trim(), day }], "SCAN")) setSaved(true);
  }
  if (saved) return <div className="flex items-center gap-3 rounded-2xl bg-mint/12 px-4 py-4 text-body font-semibold text-mint-ink"><Check className="size-5 shrink-0" strokeWidth={2.4} aria-hidden="true" />{note || CATEGORY_NAMES[chosen]} sudah tercatat, {rupiah(value ?? 0)}.</div>;
  return (
    <form onSubmit={(event) => void submit(event)} className="glass space-y-5 rounded-3xl p-5 sm:p-7">
      {check === "MATCHES" ? <p className="flex items-center gap-2 text-note font-semibold text-mint-ink"><Check className="size-4 shrink-0" strokeWidth={2.4} aria-hidden="true" />Rincian barang dan totalnya cocok.</p> : null}
      {check === "DIFFERS" ? <p className="flex items-start gap-2 text-note font-semibold text-amber-ink"><CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" /><span>Rinciannya berjumlah <Money amount={sum} />, berbeda dari totalnya. Cocokkan dengan struk.</span></p> : null}
      {twin ? <p className="flex items-start gap-2 text-note font-semibold text-amber-ink"><CopyCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" /><span>Mungkin sudah tercatat: {twin.note || "tanpa catatan"}, {rupiah(twin.amount)}, {sayDay(twin.day, today).toLowerCase()}.</span></p> : null}
      <Segmented label="Arah uang" value={kind} onChange={setKind} options={[{ value: "EXPENSE", label: "Keluar" }, { value: "INCOME", label: "Masuk" }]} />
      <div className="@container"><div className="grid gap-4 @md:grid-cols-2">
        <AmountField label="Total" value={amount} onChange={(next) => { setAmount(next); setProblem(undefined); }} problem={problem ?? (doubts.includes("AMOUNT") && amount === "" ? "Totalnya tidak terbaca. Isi dari struk." : undefined)} />
        <Field label="Tempat atau catatan" value={note} maxLength={140} onChange={(event) => setNote(event.target.value)} />
        <Select label="Kategori" value={chosen} options={list.map((entry) => ({ value: entry, label: CATEGORY_NAMES[entry] }))} onChange={(event) => setCategory(event.target.value as Category)} />
        <Select label="Dompet" value={wallet} options={wallets.map((entry) => ({ value: entry.id, label: entry.name }))} flag={doubts.includes("WALLET") ? (reading.payment ? `Di struk tertulis ${reading.payment}. Pilih dompetnya.` : "Cara bayarnya tidak terbaca.") : undefined} onChange={(event) => setWallet(event.target.value)} />
        <Field label="Tanggal" type="date" value={day} max={today} required flag={doubts.includes("DAY") ? "Tanggalnya tidak terbaca, jadi diisi hari ini." : doubts.includes("DAY_OLD") && day === draft.day ? `Lebih dari setahun lalu: ${fullDay(day)}. Benar?` : undefined} onChange={(event) => setDay(event.target.value)} />
      </div></div>
      {reading.items.length > 0 ? (
        <details className="group border-t pt-4 text-note">
          <summary className="cursor-pointer rounded font-semibold">{reading.items.length} baris di struk</summary>
          <ul className="mt-2 divide-y">{reading.items.map((item, at) => <li key={at} className="flex justify-between gap-4 py-1.5"><span className="min-w-0">{item.name}{item.quantity !== 1 ? <span className="text-muted"> × {item.quantity.toLocaleString("id-ID")}</span> : null}</span><Money amount={item.amount} /></li>)}{reading.adjustments !== 0 ? <li className="flex justify-between gap-4 py-1.5 text-muted"><span>{reading.adjustments < 0 ? "Diskon dan pembulatan" : "Pajak dan biaya"}</span><Money amount={reading.adjustments} /></li> : null}</ul>
        </details>
      ) : null}
      <Button type="submit" variant="primary" size="lg" className="w-full">{twin ? "Tetap catat" : kind === "INCOME" ? "Catat pemasukan" : "Catat pengeluaran"}</Button>
    </form>
  );
}
