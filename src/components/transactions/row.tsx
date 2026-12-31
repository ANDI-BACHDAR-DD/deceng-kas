"use client";

import { CategoryIcon } from "@/components/ui/category-icon";
import { Money } from "@/components/ui/money";
import { CATEGORY_NAMES } from "@/lib/money/names";
import type { Transaction, Wallet } from "@/lib/money/types";
import { cn } from "@/lib/utils";

const nameOf = (wallets: readonly Wallet[], id: string | null) => wallets.find((wallet) => wallet.id === id)?.name ?? "Dompet terhapus";

/** One entry. The amount carries a sign, so that nobody has to tell green from white. */
export function TransactionRow({ row, wallets, onOpen }: { row: Transaction; wallets: readonly Wallet[]; onOpen: (row: Transaction) => void }) {
  const pocket = nameOf(wallets, row.wallet_id);
  const where = row.kind === "TRANSFER" ? (row.wallet_id === row.to_wallet_id ? `Disisihkan di ${pocket}` : `${pocket} ke ${nameOf(wallets, row.to_wallet_id)}`) : pocket;
  return (
    <button type="button" onClick={() => onOpen(row)} className="flex w-full items-center gap-3 rounded-xl py-2.5 text-left transition-colors hover:bg-raised/70">
      <CategoryIcon category={row.category} className={row.kind === "INCOME" ? "bg-mint/14 text-mint-ink" : undefined} />
      <span className="min-w-0 flex-1"><span className="block truncate text-body font-semibold">{row.note || (row.category ? CATEGORY_NAMES[row.category] : "Transfer")}</span><span className="block truncate text-note text-muted">{where}</span></span>
      <Money amount={row.kind === "EXPENSE" ? -row.amount : row.amount} sign={row.kind === "INCOME"} className={cn("shrink-0 text-body font-medium", row.kind === "INCOME" && "text-mint-ink", row.kind === "TRANSFER" && "text-muted")} />
    </button>
  );
}
