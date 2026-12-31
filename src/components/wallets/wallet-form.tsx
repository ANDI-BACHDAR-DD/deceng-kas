"use client";

import { ChevronRight, Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { AmountField, readField, toField } from "@/components/ui/amount-field";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Money } from "@/components/ui/money";
import { Panel } from "@/components/ui/panel";
import { Segmented } from "@/components/ui/segmented";
import { balances } from "@/lib/money/ledger";
import { WALLET_COLOUR_NAMES, WALLET_KIND_NAMES } from "@/lib/money/names";
import { MOST, WALLET_COLOURS, WALLET_KINDS, type Wallet, type WalletColour, type WalletKind } from "@/lib/money/types";
import { cn } from "@/lib/utils";
import { useKas } from "@/stores/kas";
import { skin } from "./card";

function Form({ wallet, onDone }: { wallet: Wallet | null; onDone: () => void }) {
  const { books, edit } = useKas();
  const balance = wallet ? balances(books.wallets, books.transactions).get(wallet.id)! : 0;
  const [name, setName] = useState(wallet?.name ?? "");
  const [kind, setKind] = useState<WalletKind>(wallet?.kind ?? "BANK");
  const [colour, setColour] = useState<WalletColour>(wallet?.colour ?? WALLET_COLOURS[books.wallets.length % WALLET_COLOURS.length]!);
  const minus = balance < 0;
  const [amount, setAmount] = useState(toField(Math.abs(balance)));
  const [problems, setProblems] = useState<{ name?: string; amount?: string }>({});
  const used = wallet !== null && (books.transactions.some((row) => row.wallet_id === wallet.id || row.to_wallet_id === wallet.id) || books.bills.some((row) => row.wallet_id === wallet.id) || books.goals.some((row) => row.wallet_id === wallet.id));
  const last = books.wallets.filter((row) => !row.archived).length <= 1;

  async function submit(event: FormEvent) {
    event.preventDefault();
    const typed = readField(amount);
    const wrong = { name: name.trim() ? undefined : "Beri nama dulu, misalnya Bank BCA.", amount: typed === null || typed > MOST ? "Isi saldonya, misalnya 1.250.000." : undefined };
    setProblems(wrong);
    if (wrong.name || wrong.amount || typed === null) return;
    const now = new Date().toISOString();
    // An unchanged figure of a wallet in the red stays in the red.
    const wanted = minus && typed === -balance ? balance : typed;
    // The entries stay as they are. What the wallet began with moves by the difference.
    const opening_balance = (wallet?.opening_balance ?? 0) + wanted - balance;
    const row: Wallet = { id: wallet?.id ?? crypto.randomUUID(), name: name.trim(), kind, colour, opening_balance, sort: wallet?.sort ?? Math.max(-1, ...books.wallets.map((other) => other.sort)) + 1, archived: false, created_at: wallet?.created_at ?? now, updated_at: now };
    if (await edit([{ table: "wallets", put: row }], wallet ? `${row.name} sudah diubah.` : `${row.name} sudah ditambahkan.`)) onDone();
  }
  async function leave() {
    if (!wallet) return;
    const done = used ? await edit([{ table: "wallets", put: { ...wallet, archived: true, updated_at: new Date().toISOString() } }], `${wallet.name} diarsipkan. Riwayatnya tetap ada.`) : await edit([{ table: "wallets", drop: wallet.id }], `${wallet.name} dihapus.`);
    if (done) onDone();
  }
  return (
    <form onSubmit={(event) => void submit(event)} className="space-y-5">
      <Field label="Nama" value={name} maxLength={40} placeholder="Bank BCA" problem={problems.name} onChange={(event) => setName(event.target.value)} hint="Nama ini yang dikenali saat Anda mengetik, misalnya “kopi 28rb BCA”." />
      <Segmented label="Jenis" value={kind} onChange={setKind} options={WALLET_KINDS.map((value) => ({ value, label: WALLET_KIND_NAMES[value] }))} />
      <AmountField label={wallet ? "Saldo sekarang" : "Saldo awal"} value={amount} onChange={setAmount} problem={problems.amount} hint={minus ? "Saldonya sekarang minus. Ketik angka yang benar untuk memperbaikinya." : wallet ? "Samakan dengan saldo di aplikasi bank kalau ada selisih." : undefined} />
      <fieldset>
        <legend className="mb-2 text-note font-medium text-muted">Warna kartu</legend>
        <div className="flex flex-wrap gap-2.5">{WALLET_COLOURS.map((value) => <label key={value} className="relative"><input type="radio" name="colour" value={value} checked={colour === value} onChange={() => setColour(value)} aria-label={WALLET_COLOUR_NAMES[value]} className="peer absolute inset-0 cursor-pointer opacity-0" /><span className={cn("block size-10 rounded-full ring-offset-2 ring-offset-[var(--raised)] peer-checked:ring-2 peer-checked:ring-ink peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-indigo-ink", skin(value))} /></label>)}</div>
      </fieldset>
      <Button type="submit" variant="primary" size="lg" className="w-full">{wallet ? "Simpan" : "Tambahkan"}</Button>
      {wallet && !last ? <div className="border-t pt-3"><Button variant="ghost" className="w-full text-coral-ink" onClick={() => void leave()}>{used ? "Arsipkan dompet ini" : "Hapus dompet ini"}</Button>{used ? <p className="mt-1.5 text-center text-note text-faint">Dompet ini punya riwayat, jadi disimpan dan tidak dihapus.</p> : null}</div> : null}
    </form>
  );
}

/** The list first, then one wallet at a time in the same panel. */
export function WalletsPanel({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { books, edit } = useKas();
  const [view, setView] = useState<"LIST" | "NEW" | string>("LIST");
  const sums = balances(books.wallets, books.transactions);
  const wallet = books.wallets.find((row) => row.id === view) ?? null;
  const active = books.wallets.filter((row) => !row.archived);
  const old = books.wallets.filter((row) => row.archived);
  const close = (next: boolean) => {
    onOpenChange(next);
    if (!next) setTimeout(() => setView("LIST"), 250);
  };
  return (
    <Panel open={open} onOpenChange={close} title={view === "LIST" ? "Dompet Anda" : view === "NEW" ? "Dompet baru" : (wallet?.name ?? "Dompet Anda")}>
      {view === "LIST" || (view !== "NEW" && !wallet) ? (
        <div className="space-y-5">
          <ul className="divide-y">{active.map((row) => <li key={row.id}><button type="button" onClick={() => setView(row.id)} className="flex w-full items-center gap-3 rounded-lg py-3 text-left"><span aria-hidden="true" className={cn("h-9 w-13 shrink-0 rounded-lg", skin(row.colour))} /><span className="min-w-0 flex-1"><span className="block truncate text-body font-semibold">{row.name}</span><span className="text-note text-muted">{WALLET_KIND_NAMES[row.kind]}</span></span><Money amount={sums.get(row.id)!} className="text-body" /><ChevronRight className="size-4 shrink-0 text-muted" aria-hidden="true" /></button></li>)}</ul>
          <Button size="lg" className="w-full" onClick={() => setView("NEW")}><Plus />Tambah dompet</Button>
          {old.length > 0 ? <div><h3 className="text-note font-semibold text-muted">Diarsipkan</h3><ul className="mt-1 divide-y">{old.map((row) => <li key={row.id} className="flex items-center justify-between gap-3 py-2 text-body"><span className="min-w-0 truncate">{row.name}</span><Button size="sm" onClick={() => void edit([{ table: "wallets", put: { ...row, archived: false, updated_at: new Date().toISOString() } }], `${row.name} aktif lagi.`)}>Aktifkan</Button></li>)}</ul></div> : null}
        </div>
      ) : (
        <><Button variant="ghost" size="sm" className="mb-4 -ml-3" onClick={() => setView("LIST")}>Kembali ke daftar</Button><Form key={view} wallet={wallet} onDone={() => setView("LIST")} /></>
      )}
    </Panel>
  );
}
