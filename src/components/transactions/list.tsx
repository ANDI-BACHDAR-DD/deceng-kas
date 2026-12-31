"use client";

import { useMemo, useState } from "react";
import { Money } from "@/components/ui/money";
import { sayDay } from "@/lib/money/days";
import { flow } from "@/lib/money/ledger";
import type { Transaction, Wallet } from "@/lib/money/types";
import { TransactionPanel } from "./form";
import { TransactionRow } from "./row";

/** Entries under the day on which they happened, with what that day cost. The rows must be sorted already. */
export function DayList({ rows, wallets, today }: { rows: readonly Transaction[]; wallets: readonly Wallet[]; today: string }) {
  const [open, setOpen] = useState<Transaction | null>(null);
  const days = useMemo(() => {
    const groups: { day: string; rows: Transaction[] }[] = [];
    for (const row of rows) if (groups.at(-1)?.day === row.day) groups.at(-1)!.rows.push(row);
    else groups.push({ day: row.day, rows: [row] });
    return groups;
  }, [rows]);
  return (
    <>
      <div className="space-y-5">
        {days.map((group) => {
          const spent = flow(group.rows).expense;
          return (
            <section key={group.day} aria-label={sayDay(group.day, today)}>
              <div className="flex items-baseline justify-between gap-3 border-b pb-1.5 text-note text-muted"><h3 className="font-semibold">{sayDay(group.day, today)}</h3>{spent > 0 ? <span>keluar <Money amount={spent} /></span> : null}</div>
              <ul className="pt-1">{group.rows.map((row) => <li key={row.id}><TransactionRow row={row} wallets={wallets} onOpen={setOpen} /></li>)}</ul>
            </section>
          );
        })}
      </div>
      <TransactionPanel row={open} onClose={() => setOpen(null)} />
    </>
  );
}
