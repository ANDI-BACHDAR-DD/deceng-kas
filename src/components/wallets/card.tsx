"use client";

import { Banknote, Landmark, PiggyBank, Smartphone } from "lucide-react";
import { Money } from "@/components/ui/money";
import { WALLET_KIND_NAMES } from "@/lib/money/names";
import type { Wallet, WalletColour, WalletKind } from "@/lib/money/types";
import { cn } from "@/lib/utils";

/** Dark enough at every point that white text can be read on it. */
const SKIN: Record<WalletColour, string> = {
  indigo: "bg-[linear-gradient(135deg,#4a4dd4,#2b2d86)]", cyan: "bg-[linear-gradient(135deg,#0a7389,#0a4152)]", mint: "bg-[linear-gradient(135deg,#08764f,#07402f)]", violet: "bg-[linear-gradient(135deg,#7a3fc4,#432170)]", amber: "bg-[linear-gradient(135deg,#97590a,#573108)]", rose: "bg-[linear-gradient(135deg,#b7264a,#66162c)]", slate: "bg-[linear-gradient(135deg,#475069,#262c3c)]",
};
const ICONS: Record<WalletKind, typeof Landmark> = { BANK: Landmark, EWALLET: Smartphone, CASH: Banknote, SAVINGS: PiggyBank };
export const skin = (colour: WalletColour): string => SKIN[colour];

export function WalletCard({ wallet, balance, front = false, className }: { wallet: Wallet; balance: number; /** The balance stands large at the bottom, where a card behind another one is covered. */ front?: boolean; className?: string }) {
  const Icon = ICONS[wallet.kind];
  return (
    <span className={cn("flex h-44 w-full flex-col justify-between rounded-[1.25rem] p-4 text-left text-white shadow-[0_-0.5rem_1.25rem_-0.5rem_rgb(0_0_0/0.55),inset_0_1px_0_rgb(255_255_255/0.28)]", SKIN[wallet.colour], className)}>
      <span className="flex items-center justify-between gap-3"><span className="flex min-w-0 items-center gap-2.5 text-body font-semibold"><Icon className="size-[1.125rem] shrink-0" strokeWidth={1.9} aria-hidden="true" /><span className="truncate">{wallet.name}</span></span>{front ? null : <Money amount={balance} className="shrink-0 text-body font-medium" />}</span>
      <span className="flex items-end justify-between gap-3"><span className="text-note font-medium text-white/85">{WALLET_KIND_NAMES[wallet.kind]}</span>{front ? <Money amount={balance} className="text-2xl font-semibold tracking-[-0.03em]" /> : null}</span>
    </span>
  );
}
