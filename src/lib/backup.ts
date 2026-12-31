import { z } from "zod";
import { billSchema, budgetSchema, goalSchema, planSchema, transactionSchema, walletSchema, type Books } from "./money/types";

const backupSchema = z.object({
  app: z.literal("deceng-kas"),
  version: z.literal(1),
  made: z.iso.datetime(),
  books: z.object({ wallets: z.array(walletSchema).min(1).max(100), transactions: z.array(transactionSchema).max(100_000), budgets: z.array(budgetSchema), bills: z.array(billSchema).max(500), goals: z.array(goalSchema).max(200), plan: z.array(planSchema).length(1) }),
});

export const toBackup = (books: Books, now: Date): string => JSON.stringify({ app: "deceng-kas", version: 1, made: now.toISOString(), books }, null, 1);
/** Null when the file is something else, or when one of its rows points to a wallet that isn't in it. */
export function fromBackup(text: string): { made: string; books: Books } | null {
  try {
    const { made, books } = backupSchema.parse(JSON.parse(text));
    const wallets = new Set(books.wallets.map((wallet) => wallet.id));
    const fits = books.transactions.every((row) => wallets.has(row.wallet_id) && (row.to_wallet_id === null || wallets.has(row.to_wallet_id))) && books.bills.every((row) => wallets.has(row.wallet_id)) && books.goals.every((row) => wallets.has(row.wallet_id));
    return fits ? { made, books } : null;
  } catch {
    return null;
  }
}
