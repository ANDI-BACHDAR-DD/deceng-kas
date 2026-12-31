import { addDays, addMonths, dateIn, daysBetween, monthOf } from "./days";
import type { Bill, Transaction } from "./types";

/** Two phones that pay the same bill write the same row, so it counts once. */
export const paymentId = (bill: Pick<Bill, "id">, due: string): string => `${bill.id}:${due}`;

/** Every due day from `from` up to the day before `until`. */
export function dueDays(bill: Bill, from: string, until: string): string[] {
  if (bill.paused) return [];
  const days: string[] = [];
  const start = from > bill.starts_on ? from : bill.starts_on;
  for (let month = monthOf(start); month <= monthOf(until); month = addMonths(month, 1)) {
    if (bill.rhythm === "YEAR" && Number(month.slice(5)) !== bill.due_month) continue;
    const day = dateIn(month, bill.due_date);
    if (day >= start && day < until) days.push(day);
  }
  return days;
}

export type Due = { bill: Bill; day: string; paid: Transaction | null };
export function dues(bills: readonly Bill[], transactions: readonly Transaction[], from: string, until: string): Due[] {
  const payments = new Map(transactions.filter((row) => row.bill_id !== null).map((row) => [`${row.bill_id}:${row.bill_due}`, row]));
  return bills.flatMap((bill) => dueDays(bill, from, until).map((day) => ({ bill, day, paid: payments.get(paymentId(bill, day)) ?? null }))).sort((a, b) => a.day.localeCompare(b.day) || a.bill.name.localeCompare(b.bill.name));
}

/** Anything older than two months was most likely paid without being written down. */
export const LOOK_BACK = 62;
/** The earliest payment that is still open. */
export function nextDue(bill: Bill, transactions: readonly Transaction[], today: string): Due | null {
  const open = dues([bill], transactions, addDays(today, -LOOK_BACK), addDays(today, 400)).find((due) => due.paid === null);
  return open ?? null;
}

export type Urgency = "LATE" | "SOON" | "LATER";
/** Three days are enough to move money to the right wallet. */
export function urgency(day: string, today: string): Urgency {
  const left = daysBetween(today, day);
  return left < 0 ? "LATE" : left <= 3 ? "SOON" : "LATER";
}
export const yearly = (bill: Pick<Bill, "amount" | "rhythm">): number => (bill.rhythm === "MONTH" ? bill.amount * 12 : bill.amount);
export const yearlyTotal = (bills: readonly Bill[]): number => bills.filter((bill) => !bill.paused).reduce((sum, bill) => sum + yearly(bill), 0);
