import { z } from "zod";
import { addDays, dayOf } from "@/lib/money/days";
import { daySchema, EXPENSE_CATEGORIES, MOST, type Category, type Kind, type Transaction, type Wallet } from "@/lib/money/types";
import { parse } from "@/lib/parse/parse";

const SAYS = {
  is_receipt: "Whether the picture shows a receipt, a bill, or a screenshot of a payment or transfer",
  merchant: "Shop, company or person that was paid, or that paid, in normal capitals",
  day: "Date of the payment as YYYY-MM-DD. Indonesian dates are day before month",
  total: "What was really paid in the end, in whole rupiah. Not the cash handed over, not the change, not the balance",
  direction: "IN only if the picture shows money that its owner received",
  category: "FOOD meals, coffee, snacks. TRANSPORT fuel, parking, rides, tickets. BILLS electricity, water, internet, phone credit, rent, insurance. SHOPPING groceries, household, clothes, electronics. HOBBY sport, races, cinema, travel. RESEARCH books, courses, printing. HEALTH medicine, doctors. FAMILY donations, gifts, relatives. OTHER anything else",
  payment: "Bank, e-wallet or cash with which it was paid, as printed, such as 'BCA', 'GoPay', 'QRIS', 'Tunai'",
  amount: "Price of this line, quantity already multiplied, before discounts that stand in lines of their own",
  adjustments: "Everything between the sum of the lines and the total: tax, service and fees as plus, discounts and rounding down as minus. 0 if there is nothing",
} as const;

/**
 * The form that Gemini fills in. It has no limits on lengths, numbers or lines on purpose: Google turns a schema into a grammar, and refuses it
 * as "too many states" when a list of 60 lines has limits inside. `ReceiptReading` checks all of that afterwards.
 */
export const ReceiptForm = z.object({
  is_receipt: z.boolean().describe(SAYS.is_receipt),
  merchant: z.string().nullable().describe(SAYS.merchant),
  day: z.string().nullable().describe(SAYS.day),
  total: z.number().nullable().describe(SAYS.total),
  direction: z.enum(["OUT", "IN"]).describe(SAYS.direction),
  category: z.enum(EXPENSE_CATEGORIES).nullable().describe(SAYS.category),
  payment: z.string().nullable().describe(SAYS.payment),
  items: z.array(z.object({ name: z.string(), quantity: z.number(), amount: z.number().describe(SAYS.amount) })),
  adjustments: z.number().describe(SAYS.adjustments),
});

const short = (longest: number) => z.string().transform((text) => text.trim().slice(0, longest));
/** What stands on a receipt or a screenshot. Null means that it isn't there or can't be read. Nobody fills such a gap by guessing. */
export const ReceiptReading = z.object({
  is_receipt: z.boolean(),
  merchant: short(80).nullable(),
  day: short(10).nullable(),
  total: z.number().int().positive().max(MOST).nullable(),
  direction: z.enum(["OUT", "IN"]),
  category: z.enum(EXPENSE_CATEGORIES).nullable(),
  payment: short(40).nullable(),
  items: z.array(z.object({ name: short(80), quantity: z.number().positive().max(100_000), amount: z.number().int().min(0).max(MOST) })).max(200),
  adjustments: z.number().int().min(-MOST).max(MOST),
});
export type ReceiptReading = z.infer<typeof ReceiptReading>;

export type ReceiptDraft = { kind: Exclude<Kind, "TRANSFER">; amount: number | null; note: string; category: Category; wallet_id: string | null; day: string };
export type Check = "MATCHES" | "DIFFERS" | "NOTHING";
export type Doubt = "AMOUNT" | "DAY" | "DAY_OLD" | "WALLET";
export type Scan = { draft: ReceiptDraft; check: Check; /** What the lines and adjustments add up to. */ sum: number; doubts: Doubt[] };

/** Turns a reading into an entry. The sum is checked here with plain arithmetic, because a model that misreads a digit doesn't notice it. */
export function toScan(reading: ReceiptReading, wallets: readonly Pick<Wallet, "id" | "name" | "kind">[], now: Date, fallback: string | null): Scan {
  const today = dayOf(now);
  const doubts: Doubt[] = [];
  const sum = reading.items.reduce((total, item) => total + item.amount, 0) + reading.adjustments;
  const check: Check = reading.items.length === 0 || reading.total === null ? "NOTHING" : sum === reading.total ? "MATCHES" : "DIFFERS";
  if (reading.total === null) doubts.push("AMOUNT");
  // A receipt from tomorrow is a misread digit, and so is most likely one that is older than a year.
  const read = reading.day !== null && daySchema.safeParse(reading.day).success && reading.day <= today ? reading.day : null;
  if (read === null) doubts.push("DAY");
  else if (read < addDays(today, -366)) doubts.push("DAY_OLD");
  // The same reader as for typed sentences finds the wallet, so both know the same names.
  const said = reading.payment ? parse(`x 1000 rupiah pakai ${reading.payment}`, { wallets, today, fallback: null })[0] : undefined;
  const wallet = said && !said.doubts.includes("WALLET") && !said.doubts.includes("WALLET_UNKNOWN") ? said.wallet_id : null;
  if (!wallet) doubts.push("WALLET");
  const kind = reading.direction === "IN" ? "INCOME" : "EXPENSE";
  return { draft: { kind, amount: reading.total, note: (reading.merchant ?? "").slice(0, 80), category: kind === "INCOME" ? "OTHER_INCOME" : (reading.category ?? "OTHER"), wallet_id: wallet ?? fallback, day: read ?? today }, check, sum, doubts };
}

/** An entry that looks like the same purchase: same amount, same direction, at most a day apart. People often type first and scan the receipt later. */
export const twinOf = (draft: ReceiptDraft, rows: readonly Transaction[]): Transaction | null =>
  rows.find((row) => row.kind === draft.kind && row.amount === draft.amount && row.day >= addDays(draft.day, -1) && row.day <= addDays(draft.day, 1)) ?? null;
