"use client";

import { ArrowDown } from "lucide-react";
import { useState, type FormEvent } from "react";
import { AmountField, readField } from "@/components/ui/amount-field";
import { Button } from "@/components/ui/button";
import { Field, Select } from "@/components/ui/field";
import { Panel } from "@/components/ui/panel";
import { useDay } from "@/hooks/use-books";
import { rupiah } from "@/lib/money/format";
import { balances } from "@/lib/money/ledger";
import { MOST } from "@/lib/money/types";
import { useKas } from "@/stores/kas";

function Form({ from, onDone }: { from: string | null; onDone: () => void }) {
  const { books, add } = useKas();
  const today = useDay();
  const wallets = books.wallets.filter((wallet) => !wallet.archived);
  const [source, setSource] = useState(from ?? wallets[0]!.id);
  const [target, setTarget] = useState(wallets.find((wallet) => wallet.id !== (from ?? wallets[0]!.id))!.id);
  const [amount, setAmount] = useState("");
  const [day, setDay] = useState(today);
  const [note, setNote] = useState("");
  const [problem, setProblem] = useState<string>();
  const sums = balances(books.wallets, books.transactions);
  const value = readField(amount);
  const rest = sums.get(source)! - (value ?? 0);
  const options = wallets.map((wallet) => ({ value: wallet.id, label: `${wallet.name}, ${rupiah(sums.get(wallet.id)!)}` }));

  function choose(which: "SOURCE" | "TARGET", id: string) {
    // Choosing the same wallet twice means the other way round.
    if (which === "SOURCE") {
      if (id === target) setTarget(source);
      setSource(id);
    } else {
      if (id === source) setSource(target);
      setTarget(id);
    }
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!value || value > MOST) return setProblem("Isi nominalnya, misalnya 200.000 atau 200rb.");
    if (await add([{ kind: "TRANSFER", amount: value, wallet_id: source, to_wallet_id: target, category: null, note: note.trim() || "Transfer antardompet", day }], "FORM", `${rupiah(value)} dipindahkan. Pemasukan dan pengeluaran tidak berubah.`)) onDone();
  }
  return (
    <form onSubmit={(event) => void submit(event)} className="space-y-4">
      <AmountField label="Nominal" value={amount} autoFocus onChange={(next) => { setAmount(next); setProblem(undefined); }} problem={problem} />
      <Select label="Dari" value={source} options={options} onChange={(event) => choose("SOURCE", event.target.value)} hint={value && rest < 0 ? `Saldonya kurang ${rupiah(-rest)}. Tetap bisa dicatat.` : undefined} />
      <ArrowDown className="mx-auto size-5 text-muted" aria-hidden="true" />
      <Select label="Ke" value={target} options={options} onChange={(event) => choose("TARGET", event.target.value)} />
      <div className="grid grid-cols-2 gap-3 max-[22rem]:grid-cols-1">
        <Field label="Tanggal" type="date" value={day} max={today} required onChange={(event) => setDay(event.target.value)} />
        <Field label="Catatan" value={note} maxLength={140} placeholder="Boleh kosong" onChange={(event) => setNote(event.target.value)} />
      </div>
      <Button type="submit" variant="primary" size="lg" className="w-full">Pindahkan</Button>
    </form>
  );
}
export function TransferPanel({ open, onOpenChange, from }: { open: boolean; onOpenChange: (open: boolean) => void; from: string | null }) {
  return <Panel open={open} onOpenChange={onOpenChange} title="Transfer antardompet" description="Uangnya hanya berpindah tempat, jadi tidak dihitung sebagai pengeluaran.">{open ? <Form from={from} onDone={() => onOpenChange(false)} /> : null}</Panel>;
}
