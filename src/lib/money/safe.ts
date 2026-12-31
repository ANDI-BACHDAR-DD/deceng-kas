import { balances, flow, within } from "./ledger";
import { dues, LOOK_BACK } from "./bills";
import { addDays, cycleOf, daysBetween, daysOf, type Cycle } from "./days";
import type { Books, Transaction } from "./types";

export type Status = "ON_TRACK" | "CAUTION" | "OVERSPENT";
export type Safe = {
  cycle: Cycle;
  /** Days until payday, today included. */
  daysLeft: number;
  /** What the envelopes add up to. Zero when there are none. */
  budget: number;
  /** Everything spent since payday, bills included. */
  spent: number;
  /** Bills that are late or due before payday, and that nobody has paid yet. */
  billsOpen: number;
  /** What the wallets for daily life hold, savings left out. */
  cash: number;
  /** Which of the two sets the limit: the envelopes, or the money that is really there. */
  limitedBy: "BUDGET" | "CASH";
  /** What today may cost in all. It was fixed this morning, so it doesn't shrink while somebody spends it. */
  allowance: number;
  spentToday: number;
  /** What is left of it now. Below zero when today cost too much. */
  left: number;
  /** What tomorrow may cost if nothing more is spent today. Null on the last day before payday. */
  tomorrow: number | null;
  /** The even share of a day, if every day cost the same. */
  even: number;
  status: Status;
};

/** Paying a bill was planned, so it is no reason to call a day expensive. */
export const isDaily = (row: Transaction): boolean => row.kind === "EXPENSE" && row.bill_id === null;
const sum = (rows: readonly { amount: number }[]) => rows.reduce((total, row) => total + row.amount, 0);
/** Always down, so that the days together never cost more than there is. */
const share = (pool: number, days: number) => (pool <= 0 ? 0 : Math.floor(pool / days));

/**
 * What can be spent today without being short before payday:
 * (what is left of the budget − bills that are still open) ÷ days until payday.
 * Nobody can spend money they don't have, so the wallets set a second limit, and the lower one counts.
 */
export function safeToSpend(books: Books, today: string): Safe {
  const cycle = cycleOf(today, books.plan[0]?.pay_date ?? 1);
  const rows = within(books.transactions, cycle.start, cycle.next).filter((row) => row.day <= today);
  const spent = flow(rows).expense;
  const spentToday = sum(rows.filter((row) => row.day === today && isDaily(row)));
  const inCycle = dues(books.bills, books.transactions, cycle.start, cycle.next);
  // A bill that is late is still owed, also when it was due before payday.
  const before = addDays(today, -LOOK_BACK);
  const billsOpen = sum(dues(books.bills, books.transactions, before < cycle.start ? before : cycle.start, cycle.next).filter((due) => due.paid === null).map((due) => due.bill));
  const budget = books.budgets.reduce((total, row) => total + row.monthly_limit, 0);
  const amounts = balances(books.wallets, books.transactions.filter((row) => row.day <= today));
  const cash = books.wallets.filter((wallet) => wallet.kind !== "SAVINGS" && !wallet.archived).reduce((total, wallet) => total + amounts.get(wallet.id)!, 0);

  const byBudget = budget - spent - billsOpen;
  const byCash = cash - billsOpen;
  const limitedBy = budget === 0 || byCash < byBudget ? "CASH" : "BUDGET";
  const pool = limitedBy === "CASH" ? byCash : byBudget;
  const daysLeft = daysBetween(today, cycle.next);
  const allowance = share(pool + spentToday, daysLeft);
  const left = pool + spentToday <= 0 ? Math.min(pool, 0) : allowance - spentToday;
  const planned = sum(inCycle.map((due) => due.bill));
  const even = share((limitedBy === "BUDGET" ? budget : pool + spent) - planned, cycle.length);
  const status: Status = left < 0 || pool + spentToday <= 0 ? "OVERSPENT" : spentToday >= allowance * 0.8 || allowance < even * 0.6 ? "CAUTION" : "ON_TRACK";
  return { cycle, daysLeft, budget, spent, billsOpen, cash, limitedBy, allowance, spentToday, left, tomorrow: daysLeft > 1 ? share(pool, daysLeft - 1) : null, even, status };
}

export type Strip = { day: string; when: "PAST" | "TODAY" | "FUTURE"; spent: number }[];
/** One entry for each day of the cycle, for the row of pills. */
export function strip(books: Books, today: string): Strip {
  const cycle = cycleOf(today, books.plan[0]?.pay_date ?? 1);
  const sums = new Map<string, number>();
  for (const row of within(books.transactions, cycle.start, cycle.next)) if (isDaily(row)) sums.set(row.day, (sums.get(row.day) ?? 0) + row.amount);
  return daysOf(cycle).map((day) => ({ day, when: day < today ? "PAST" : day === today ? "TODAY" : "FUTURE", spent: sums.get(day) ?? 0 }));
}
