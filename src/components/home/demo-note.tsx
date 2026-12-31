"use client";

import { ArrowRight, RotateCcw } from "lucide-react";
import { useState, type FormEvent } from "react";
import { AmountField, readField } from "@/components/ui/amount-field";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { untouched } from "@/lib/money/start";
import type { Books } from "@/lib/money/types";
import { useKas } from "@/stores/kas";

/** Says that the figures are invented, and offers the way to one's own. */
export function DemoNote() {
  const { begin, resetDemo } = useKas();
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5 px-1 text-note">
      <p><b className="font-semibold">Keuangan Pribadi, Demo Mode.</b> <span className="text-muted">Semua angkanya karangan, jadi silakan dicoba.</span></p>
      <div className="flex flex-wrap gap-1.5"><Button variant="mint" size="sm" onClick={() => void begin()}>Mulai dengan data saya<ArrowRight /></Button><Button variant="ghost" size="sm" onClick={() => void resetDemo()}><RotateCcw />Ulangi contoh</Button></div>
    </div>
  );
}

/** The two things nobody else can know: what is in the wallets, and when the salary comes. */
export function Setup({ books }: { books: Books }) {
  const { edit, load } = useKas();
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [date, setDate] = useState("1");
  const [problem, setProblem] = useState<string>();
  if (!untouched(books) || !books.plan[0]) return null;
  const plan = books.plan[0];
  async function submit(event: FormEvent) {
    event.preventDefault();
    const values = books.wallets.map((wallet) => ({ wallet, value: (amounts[wallet.id] ?? "").trim() === "" ? 0 : readField(amounts[wallet.id]!) }));
    const pay_date = Number(date);
    if (values.some(({ value }) => value === null)) return setProblem("Ada saldo yang belum terbaca. Tulis angkanya saja, misalnya 1.250.000.");
    if (!Number.isInteger(pay_date) || pay_date < 1 || pay_date > 31) return setProblem("Tanggal gajian antara 1 dan 31.");
    const updated_at = new Date().toISOString();
    await edit([...values.map(({ wallet, value }) => ({ table: "wallets" as const, put: { ...wallet, opening_balance: value!, updated_at } })), { table: "plan", put: { ...plan, pay_date, updated_at } }], "Siap. Sekarang ketik pengeluaran pertama Anda di atas.");
  }
  return (
    <form onSubmit={(event) => void submit(event)} className="glass rounded-3xl p-5 sm:p-7">
      <h2 className="text-xl font-semibold tracking-[-0.02em]">Mulai dari saldo sekarang</h2>
      <p className="mt-1.5 max-w-[60ch] text-body text-muted">Isi kira-kira juga tidak apa-apa. Nama dompet, saldo, dan tanggalnya bisa diubah kapan saja.</p>
      <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {books.wallets.map((wallet) => <AmountField key={wallet.id} label={wallet.name} value={amounts[wallet.id] ?? ""} onChange={(value) => { setAmounts((old) => ({ ...old, [wallet.id]: value })); setProblem(undefined); }} />)}
        <Field label="Gajian setiap tanggal" type="number" inputMode="numeric" min={1} max={31} required value={date} onChange={(event) => setDate(event.target.value)} className="font-mono" />
      </div>
      {problem ? <p role="alert" className="mt-3 text-note font-medium text-coral-ink">{problem}</p> : null}
      <div className="mt-5 flex flex-wrap gap-2"><Button type="submit" variant="primary">Simpan dan mulai</Button><Button variant="ghost" onClick={() => void load("demo")}>Kembali ke contoh</Button></div>
    </form>
  );
}
