"use client";

import { motion } from "framer-motion";
import { ArrowLeftRight, Settings2 } from "lucide-react";
import { useState } from "react";
import { WalletCard } from "@/components/wallets/card";
import { TransferPanel } from "@/components/wallets/transfer-form";
import { WalletsPanel } from "@/components/wallets/wallet-form";
import { Button } from "@/components/ui/button";
import { Money } from "@/components/ui/money";
import { balances } from "@/lib/money/ledger";
import type { Books } from "@/lib/money/types";
import { SPRING } from "@/lib/utils";

/** Cards behind each other, as in the wallet of a phone. A tap brings one to the front. */
export function WalletStack({ books }: { books: Books }) {
  const [front, setFront] = useState<string | null>(null);
  const [panel, setPanel] = useState<"TRANSFER" | "WALLETS" | null>(null);
  const wallets = books.wallets.filter((wallet) => !wallet.archived);
  const sums = balances(books.wallets, books.transactions);
  const chosen = wallets.some((wallet) => wallet.id === front) ? front : (wallets[0]?.id ?? null);
  const order = [...wallets.filter((wallet) => wallet.id !== chosen).reverse(), ...wallets.filter((wallet) => wallet.id === chosen)];
  const total = wallets.reduce((sum, wallet) => sum + sums.get(wallet.id)!, 0);
  return (
    <section aria-labelledby="dompet">
      <div className="mb-4 flex items-baseline justify-between gap-3 px-1"><h2 id="dompet" className="text-lg font-semibold tracking-[-0.02em]">Dompet</h2><p className="text-note text-muted">Semua <Money amount={total} className="text-body font-semibold text-ink" /></p></div>
      <ul>
        {order.map((wallet, index) => (
          <motion.li key={wallet.id} layout transition={SPRING} className="relative" style={{ marginTop: index === 0 ? 0 : "-7.75rem", zIndex: index }}>
            <button type="button" onClick={() => setFront(wallet.id)} aria-pressed={wallet.id === chosen} aria-label={`Bawa ${wallet.name} ke depan`} className="block w-full rounded-[1.25rem] text-left transition-transform duration-200 hover:-translate-y-1"><WalletCard wallet={wallet} balance={sums.get(wallet.id)!} front={wallet.id === chosen} /></button>
          </motion.li>
        ))}
      </ul>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Button onClick={() => setPanel("TRANSFER")} disabled={wallets.length < 2}><ArrowLeftRight />Transfer</Button>
        <Button onClick={() => setPanel("WALLETS")}><Settings2 />Kelola</Button>
      </div>
      <TransferPanel open={panel === "TRANSFER"} onOpenChange={(open) => setPanel(open ? "TRANSFER" : null)} from={chosen} />
      <WalletsPanel open={panel === "WALLETS"} onOpenChange={(open) => setPanel(open ? "WALLETS" : null)} />
    </section>
  );
}
