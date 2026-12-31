import { z } from "zod";

/** Rupiah have no cents in daily life, so every amount is a whole number. The limit is far below where whole numbers in JavaScript stop being exact. */
export const MOST = 1_000_000_000_000;
export const amountSchema = z.number().int().min(1).max(MOST);
const balanceSchema = z.number().int().min(-MOST).max(MOST);

/** YYYY-MM-DD on the calendar of whoever keeps the books. A time zone would move purchases to another day on a trip. */
export const daySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((day) => {
  const [year, month, date] = day.split("-").map(Number) as [number, number, number];
  return month >= 1 && month <= 12 && date >= 1 && date <= new Date(Date.UTC(year, month, 0)).getUTCDate();
});
const momentSchema = z.iso.datetime();
const idSchema = z.string().min(1).max(80);

export const WALLET_KINDS = ["BANK", "EWALLET", "CASH", "SAVINGS"] as const;
export type WalletKind = (typeof WALLET_KINDS)[number];
export const WALLET_COLOURS = ["indigo", "cyan", "mint", "violet", "amber", "rose", "slate"] as const;
export type WalletColour = (typeof WALLET_COLOURS)[number];

export const EXPENSE_CATEGORIES = ["FOOD", "TRANSPORT", "BILLS", "SHOPPING", "HOBBY", "RESEARCH", "HEALTH", "FAMILY", "OTHER"] as const;
export const INCOME_CATEGORIES = ["SALARY", "BUSINESS", "GIFT", "OTHER_INCOME"] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];
export type IncomeCategory = (typeof INCOME_CATEGORIES)[number];
export type Category = ExpenseCategory | IncomeCategory;
export const isExpenseCategory = (category: string | null): category is ExpenseCategory => (EXPENSE_CATEGORIES as readonly (string | null)[]).includes(category);
export const isIncomeCategory = (category: string | null): category is IncomeCategory => (INCOME_CATEGORIES as readonly (string | null)[]).includes(category);

const stamps = { created_at: momentSchema, updated_at: momentSchema };

export const walletSchema = z.object({
  id: idSchema,
  name: z.string().trim().min(1).max(40),
  kind: z.enum(WALLET_KINDS),
  colour: z.enum(WALLET_COLOURS),
  /** What was in it before the first entry. The balance of today is counted from here and never stored, so it can't drift away from the entries. */
  opening_balance: balanceSchema,
  sort: z.number().int().min(0).max(1000),
  archived: z.boolean(),
  ...stamps,
});
export type Wallet = z.infer<typeof walletSchema>;

export const KINDS = ["INCOME", "EXPENSE", "TRANSFER"] as const;
export type Kind = (typeof KINDS)[number];
export const SOURCES = ["TYPED", "VOICE", "SCAN", "FORM", "BILL", "GOAL", "DEMO"] as const;
export type Source = (typeof SOURCES)[number];

export const transactionSchema = z
  .object({
    id: idSchema,
    kind: z.enum(KINDS),
    amount: amountSchema,
    wallet_id: idSchema,
    /** Only for transfers: where the money went. It may be the same wallet when money is only set aside for a goal. */
    to_wallet_id: idSchema.nullable(),
    category: z.enum([...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES]).nullable(),
    note: z.string().trim().max(140),
    day: daySchema,
    source: z.enum(SOURCES),
    /** The bill that this pays, and the day on which that payment was due. */
    bill_id: idSchema.nullable(),
    bill_due: daySchema.nullable(),
    goal_id: idSchema.nullable(),
    ...stamps,
  })
  .refine((row) => (row.kind === "TRANSFER" ? row.to_wallet_id !== null && row.category === null && (row.to_wallet_id !== row.wallet_id || row.goal_id !== null) : row.to_wallet_id === null), "A transfer needs two wallets, and nothing else has a second one.")
  .refine((row) => (row.kind === "EXPENSE" ? isExpenseCategory(row.category) : row.kind === "INCOME" ? isIncomeCategory(row.category) : true), "The category doesn't fit the kind.");
export type Transaction = z.infer<typeof transactionSchema>;

/** One envelope for each category, so the category is its name. */
export const budgetSchema = z.object({ id: z.enum(EXPENSE_CATEGORIES), monthly_limit: amountSchema, ...stamps });
export type Budget = z.infer<typeof budgetSchema>;

export const RHYTHMS = ["MONTH", "YEAR"] as const;
export type Rhythm = (typeof RHYTHMS)[number];
export const billSchema = z.object({
  id: idSchema,
  name: z.string().trim().min(1).max(60),
  amount: amountSchema,
  category: z.enum(EXPENSE_CATEGORIES),
  wallet_id: idSchema,
  rhythm: z.enum(RHYTHMS),
  /** The 31st means the last day in shorter months. */
  due_date: z.number().int().min(1).max(31),
  /** Only for yearly bills. */
  due_month: z.number().int().min(1).max(12).nullable(),
  /** Nothing before this day is owed. */
  starts_on: daySchema,
  paused: z.boolean(),
  ...stamps,
}).refine((row) => (row.rhythm === "YEAR") === (row.due_month !== null), "Only a yearly bill has a month.");
export type Bill = z.infer<typeof billSchema>;

export const GOAL_ICONS = ["shield", "plane", "mountain", "laptop", "home", "car", "heart", "star"] as const;
export const goalSchema = z.object({
  id: idSchema,
  name: z.string().trim().min(1).max(60),
  icon: z.enum(GOAL_ICONS),
  target_amount: amountSchema,
  target_day: daySchema.nullable(),
  /** Where the money lies. */
  wallet_id: idSchema,
  /** What was already saved when the goal was written down. */
  saved_before: z.number().int().min(0).max(MOST),
  done: z.boolean(),
  ...stamps,
});
export type Goal = z.infer<typeof goalSchema>;

/** The one row of settings that belongs to the money and not to the device. */
export const planSchema = z.object({ id: z.literal("plan"), pay_date: z.number().int().min(1).max(31), ...stamps });
export type Plan = z.infer<typeof planSchema>;

export type Books = { wallets: Wallet[]; transactions: Transaction[]; budgets: Budget[]; bills: Bill[]; goals: Goal[]; plan: Plan[] };
export const TABLES = ["wallets", "transactions", "budgets", "bills", "goals", "plan"] as const;
export type Table = (typeof TABLES)[number];
export type RowOf<T extends Table> = Books[T][number];
export const EMPTY: Books = { wallets: [], transactions: [], budgets: [], bills: [], goals: [], plan: [] };
export const SCHEMAS: { [T in Table]: z.ZodType<RowOf<T>> } = { wallets: walletSchema, transactions: transactionSchema, budgets: budgetSchema, bills: billSchema, goals: goalSchema, plan: planSchema };
