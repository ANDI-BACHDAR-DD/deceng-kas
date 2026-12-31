"use client";

import { motion } from "framer-motion";
import { X } from "lucide-react";
import { CategoryIcon } from "@/components/ui/category-icon";
import { Money } from "@/components/ui/money";
import type { Due } from "@/lib/money/bills";
import { sayDay, shortDay } from "@/lib/money/days";
import { rupiah } from "@/lib/money/format";
import { CATEGORY_NAMES } from "@/lib/money/names";
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, type Category, type Wallet } from "@/lib/money/types";
import type { Item } from "@/lib/parse/parse";
import { cn, SPRING } from "@/lib/utils";
import { ChipSelect } from "./chip-select";

export type Shown = Item & { key: string; /** The open bill that this seems to pay. */ due: Due | null; /** Somebody said that it is something else. */ apart?: boolean };
export const ready = (item: Item): boolean => !item.doubts.includes("AMOUNT") && item.wallet_id !== null;

const kinds = [{ value: "EXPENSE", label: "Keluar" }, { value: "INCOME", label: "Masuk" }] as const;
const names = (list: readonly Category[]) => list.map((value) => ({ value, label: CATEGORY_NAMES[value] }));

/** What the reader understood, one row for each entry. Everything can be put right here before anything is saved. */
export function Preview({ items, wallets, today, onChange, onRemove }: { items: readonly Shown[]; wallets: readonly Wallet[]; today: string; onChange: (key: string, change: Partial<Shown>) => void; onRemove: (key: string) => void }) {
  const pockets = wallets.map((wallet) => ({ value: wallet.id, label: wallet.name }));
  return (
    <ul className="divide-y" aria-label="Yang akan dicatat">
      {items.map((item) => (
        <motion.li key={item.key} layout="position" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={SPRING} className="flex items-start gap-3 py-3">
          <CategoryIcon category={item.category} className="max-[399px]:hidden" />
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-3">
              <p className="min-w-0 truncate text-body font-semibold">{item.note || (item.category ? CATEGORY_NAMES[item.category] : "Transfer")}</p>
              <Money amount={item.kind === "EXPENSE" ? -item.amount : item.amount} sign={item.kind === "INCOME"} className={cn("text-body font-semibold", item.kind === "INCOME" && "text-mint-ink", item.doubts.includes("AMOUNT") && "text-amber-ink")} />
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {item.kind === "TRANSFER" ? (
                <><ChipSelect label="Dari dompet" value={item.wallet_id ?? ""} options={pockets.filter((option) => option.value !== item.to_wallet_id)} flag={item.doubts.includes("WALLET")} onChange={(wallet_id) => onChange(item.key, { wallet_id, doubts: item.doubts.filter((doubt) => doubt !== "WALLET") })} /><span className="text-note text-muted">ke</span><ChipSelect label="Ke dompet" value={item.to_wallet_id ?? ""} options={pockets.filter((option) => option.value !== item.wallet_id)} onChange={(to_wallet_id) => onChange(item.key, { to_wallet_id })} /></>
              ) : (
                <>
                  <ChipSelect label="Arah uang" value={item.kind} options={kinds} onChange={(kind) => onChange(item.key, kind === "INCOME" ? { kind: "INCOME", category: "OTHER_INCOME" } : { kind: "EXPENSE", category: "OTHER" })} />
                  <ChipSelect label="Kategori" value={item.category ?? ""} options={names(item.kind === "INCOME" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES)} onChange={(category) => onChange(item.key, { category: category as Category })} />
                  <ChipSelect label="Dompet" value={item.wallet_id ?? ""} options={pockets} flag={item.doubts.includes("WALLET_UNKNOWN")} onChange={(wallet_id) => onChange(item.key, { wallet_id, doubts: item.doubts.filter((doubt) => doubt === "AMOUNT"), unknown: null })} />
                </>
              )}
              {item.day !== today ? <span className="rounded-lg bg-cyan/12 px-2.5 py-1.5 text-note font-semibold text-cyan-ink">{sayDay(item.day, today)}</span> : null}
            </div>
            {item.due ? <label className="mt-2.5 flex min-h-8 w-fit cursor-pointer items-center gap-2 text-note text-muted"><input type="checkbox" checked={!item.apart} onChange={(event) => onChange(item.key, { apart: !event.target.checked })} className="size-4 accent-[#6366f1]" />Lunasi tagihan {item.due.bill.name}, {shortDay(item.due.day)}</label> : null}
            {item.doubts.includes("AMOUNT") ? <p className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-note text-amber-ink">Maksudnya {rupiah(item.amount)}?<span className="flex gap-1.5"><button type="button" onClick={() => onChange(item.key, { doubts: item.doubts.filter((doubt) => doubt !== "AMOUNT") })} className="min-h-8 rounded-lg bg-amber/18 px-3 font-semibold">Ya, benar</button><button type="button" onClick={() => onChange(item.key, { amount: item.amount / 1000, doubts: item.doubts.filter((doubt) => doubt !== "AMOUNT") })} className="min-h-8 rounded-lg px-2 font-semibold underline underline-offset-4">Bukan, {rupiah(item.amount / 1000)}</button></span></p> : null}
            {item.unknown ? <p className="mt-2 text-note text-amber-ink">Dompet {item.unknown.toUpperCase()} belum ada, jadi dicatat dari dompet di atas.</p> : null}
          </div>
          <button type="button" onClick={() => onRemove(item.key)} aria-label={`Buang ${item.note || "baris ini"}`} className="-mr-1.5 grid size-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-raised-2 hover:text-ink"><X className="size-4" /></button>
        </motion.li>
      ))}
    </ul>
  );
}
