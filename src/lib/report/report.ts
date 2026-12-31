import { addMonths, dateIn, lengthOf, monthOf } from "@/lib/money/days";
import { balances, byCategory, flow, inMonth, months, type Month, type Slice } from "@/lib/money/ledger";
import { INCOME_CATEGORIES, type Books, type IncomeCategory, type Transaction, type Wallet } from "@/lib/money/types";

export type WalletLine = { wallet: Wallet; opening: number; income: number; expense: number; moved: number; closing: number };
export type Report = {
  month: string;
  income: number;
  expense: number;
  net: number;
  /** Oldest first, as in a bank statement. */
  rows: Transaction[];
  spending: Slice[];
  earning: { category: IncomeCategory; amount: number }[];
  wallets: WalletLine[];
  opening: number;
  closing: number;
  before: Month[];
};

const oldestFirst = (a: Transaction, b: Transaction) => a.day.localeCompare(b.day) || a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id);

/** One month of the books. For every wallet, opening + income − expenses + transfers is the closing balance, to the rupiah. */
export function reportOf(books: Books, month: string): Report {
  const rows = inMonth(books.transactions, month).sort(oldestFirst);
  const { income, expense } = flow(rows);
  const first = `${month}-01`;
  const start = balances(books.wallets, books.transactions.filter((row) => row.day < first));
  const wallets = books.wallets.flatMap((wallet): WalletLine[] => {
    const line: WalletLine = { wallet, opening: start.get(wallet.id)!, income: 0, expense: 0, moved: 0, closing: 0 };
    for (const row of rows) {
      if (row.kind === "INCOME" && row.wallet_id === wallet.id) line.income += row.amount;
      if (row.kind === "EXPENSE" && row.wallet_id === wallet.id) line.expense += row.amount;
      if (row.kind === "TRANSFER" && row.wallet_id === wallet.id) line.moved -= row.amount;
      if (row.kind === "TRANSFER" && row.to_wallet_id === wallet.id) line.moved += row.amount;
    }
    line.closing = line.opening + line.income - line.expense + line.moved;
    // An archived wallet that is empty and quiet has nothing to say.
    return wallet.archived && line.opening === 0 && line.closing === 0 && line.income + line.expense === 0 && line.moved === 0 ? [] : [line];
  });
  const earned = new Map<IncomeCategory, number>();
  for (const row of rows) if (row.kind === "INCOME") earned.set(row.category as IncomeCategory, (earned.get(row.category as IncomeCategory) ?? 0) + row.amount);
  return {
    month, income, expense, net: income - expense, rows, spending: byCategory(rows), wallets,
    earning: INCOME_CATEGORIES.flatMap((category) => (earned.has(category) ? [{ category, amount: earned.get(category)! }] : [])).sort((a, b) => b.amount - a.amount),
    opening: wallets.reduce((sum, line) => sum + line.opening, 0), closing: wallets.reduce((sum, line) => sum + line.closing, 0), before: months(books.transactions, month, 6),
  };
}

export type Point = { date: number; now: number | null; before: number | null };
/** Spending added up day by day, next to the month before. The line of this month ends today. */
export function velocity(books: Books, month: string, today: string): Point[] {
  const last = addMonths(month, -1);
  const sums = (which: string) => {
    const days = new Array<number>(32).fill(0);
    for (const row of books.transactions) if (row.kind === "EXPENSE" && monthOf(row.day) === which) days[Number(row.day.slice(8))]! += row.amount;
    for (let date = 1; date < days.length; date += 1) days[date]! += days[date - 1]!;
    return days;
  };
  const [now, before] = [sums(month), sums(last)];
  const length = lengthOf(month);
  return Array.from({ length }, (_, at) => {
    const date = at + 1;
    return { date, now: dateIn(month, date) <= today ? now[date]! : null, before: before[Math.min(date, lengthOf(last))]! };
  });
}
