import { byCategory, within } from "./ledger";
import { cycleOf } from "./days";
import { EXPENSE_CATEGORIES, type Books, type ExpenseCategory } from "./types";

export type Level = "GOOD" | "NEAR" | "FULL";
/** Green below 75 percent, amber up to the limit, red from the limit on. */
export const level = (spent: number, limit: number): Level => (spent >= limit ? "FULL" : spent * 100 >= limit * 75 ? "NEAR" : "GOOD");

export type Envelope = { category: ExpenseCategory; limit: number | null; spent: number; left: number; level: Level };
/** Every envelope since the last payday, and every category that cost something without having one. */
export function envelopes(books: Books, today: string): Envelope[] {
  const cycle = cycleOf(today, books.plan[0]?.pay_date ?? 1);
  const spent = new Map(byCategory(within(books.transactions, cycle.start, cycle.next)).map((slice) => [slice.category, slice.amount]));
  const limits = new Map(books.budgets.map((budget) => [budget.id, budget.monthly_limit]));
  return EXPENSE_CATEGORIES.flatMap((category): Envelope[] => {
    const limit = limits.get(category) ?? null;
    const cost = spent.get(category) ?? 0;
    if (limit === null && cost === 0) return [];
    return [{ category, limit, spent: cost, left: (limit ?? 0) - cost, level: limit === null ? "GOOD" : level(cost, limit) }];
  });
}
