"use client";

import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Money } from "@/components/ui/money";
import { urgency, type Due } from "@/lib/money/bills";
import { sayDue, shortDay } from "@/lib/money/days";
import { cn } from "@/lib/utils";
import { useKas } from "@/stores/kas";

/** A bill that waits, with the one press that pays and writes it down. */
export function DueRow({ due, today }: { due: Due; today: string }) {
  const pay = useKas((state) => state.pay);
  const how = urgency(due.day, today);
  return (
    <li className="flex items-center gap-3 py-3">
      <span className={cn("grid size-11 shrink-0 place-items-center rounded-xl text-center font-mono text-lg leading-none font-semibold tabular-nums", how === "LATE" ? "bg-coral/16 text-coral-ink" : how === "SOON" ? "bg-amber/16 text-amber-ink" : "bg-raised-2 text-muted")} aria-hidden="true">{Number(due.day.slice(8))}</span>
      <div className="min-w-0 flex-1"><p className="truncate text-body font-semibold">{due.bill.name}</p><p className="text-note text-muted"><Money amount={due.bill.amount} className="mr-2.5" /><span className={cn(how === "LATE" ? "font-semibold text-coral-ink" : how === "SOON" ? "font-semibold text-amber-ink" : "")}>{shortDay(due.day)}, {sayDue(due.day, today)}</span></p></div>
      <Button size="sm" aria-label={`Bayar dan catat ${due.bill.name}`} onClick={() => void pay(due.bill, due.day, due.bill.wallet_id, due.bill.amount)}><Check />Bayar</Button>
    </li>
  );
}
