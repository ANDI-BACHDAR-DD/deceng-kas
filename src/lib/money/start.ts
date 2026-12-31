import type { Books, Wallet } from "./types";

/** The first page of somebody's own books: three empty wallets, and payday on the 1st until they say otherwise. */
export function freshBooks(now: Date, newId: () => string): Books {
  const stamps = { created_at: now.toISOString(), updated_at: now.toISOString() };
  const wallet = (name: string, kind: Wallet["kind"], colour: Wallet["colour"], sort: number): Wallet => ({ id: newId(), name, kind, colour, opening_balance: 0, sort, archived: false, ...stamps });
  return { wallets: [wallet("Bank Utama", "BANK", "indigo", 0), wallet("E-wallet & QRIS", "EWALLET", "cyan", 1), wallet("Tunai", "CASH", "mint", 2)], transactions: [], budgets: [], bills: [], goals: [], plan: [{ id: "plan", pay_date: 1, ...stamps }] };
}

export const untouched = (books: Books): boolean => books.transactions.length + books.budgets.length + books.bills.length + books.goals.length === 0 && books.wallets.every((wallet) => wallet.opening_balance === 0 && wallet.created_at === wallet.updated_at);
