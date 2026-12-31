import { addMonths, monthOf } from "./days";
import { EXPENSE_CATEGORIES, isExpenseCategory, type ExpenseCategory, type Transaction, type Wallet } from "./types";

/** The balance of each wallet: what was in it at first, plus everything that came, minus everything that went. */
export function balances(wallets: readonly Wallet[], transactions: readonly Transaction[]): Map<string, number> {
  const sums = new Map(wallets.map((wallet) => [wallet.id, wallet.opening_balance]));
  const add = (id: string | null, amount: number) => {
    const before = id === null ? undefined : sums.get(id);
    if (id !== null && before !== undefined) sums.set(id, before + amount);
  };
  for (const row of transactions) {
    add(row.wallet_id, row.kind === "INCOME" ? row.amount : -row.amount);
    if (row.kind === "TRANSFER") add(row.to_wallet_id, row.amount);
  }
  return sums;
}

export type Flow = { income: number; expense: number };
/** Money that only moves between two own wallets is neither earned nor spent. */
export function flow(transactions: readonly Transaction[]): Flow {
  const sum: Flow = { income: 0, expense: 0 };
  for (const row of transactions) {
    if (row.kind === "INCOME") sum.income += row.amount;
    else if (row.kind === "EXPENSE") sum.expense += row.amount;
  }
  return sum;
}
export const within = (transactions: readonly Transaction[], start: string, next: string): Transaction[] => transactions.filter((row) => row.day >= start && row.day < next);
export const inMonth = (transactions: readonly Transaction[], month: string): Transaction[] => transactions.filter((row) => monthOf(row.day) === month);

export type Slice = { category: ExpenseCategory; amount: number };
/** Spending by category, the largest first. Categories without spending are left out. */
export function byCategory(transactions: readonly Transaction[]): Slice[] {
  const sums = new Map<ExpenseCategory, number>();
  for (const row of transactions) if (row.kind === "EXPENSE" && isExpenseCategory(row.category)) sums.set(row.category, (sums.get(row.category) ?? 0) + row.amount);
  return EXPENSE_CATEGORIES.flatMap((category) => (sums.has(category) ? [{ category, amount: sums.get(category)! }] : [])).sort((a, b) => b.amount - a.amount);
}

export type Month = Flow & { month: string; net: number };
/** The last months up to and including this one, also those in which nothing happened. */
export function months(transactions: readonly Transaction[], last: string, count: number): Month[] {
  const wanted = Array.from({ length: count }, (_, at) => addMonths(last, at - count + 1));
  const rows = new Map(wanted.map((month) => [month, [] as Transaction[]]));
  for (const row of transactions) rows.get(monthOf(row.day))?.push(row);
  return wanted.map((month) => {
    const sum = flow(rows.get(month)!);
    return { month, ...sum, net: sum.income - sum.expense };
  });
}

/** Newest first. Entries of one day stand in the order in which they were written down. */
export const newestFirst = (a: Transaction, b: Transaction): number => b.day.localeCompare(a.day) || b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id);
