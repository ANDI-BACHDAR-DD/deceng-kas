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

const COMMON = new Set(["tagihan", "bayar", "bulan", "bulanan", "langganan", "iuran", "rumah", "kantor", "tahunan", "biaya", "cicilan", "untuk", "dari"]);
const telling = (text: string) => text.toLowerCase().split(/[^\p{L}\d]+/u).filter((word) => word.length >= 3 && !COMMON.has(word));
/** The open bill that somebody means who writes "bayar listrik 450rb". Without this the bill would stay open, and its money would be counted twice. */
export function billFor(note: string, bills: readonly Bill[], transactions: readonly Transaction[], today: string): Due | null {
  const said = new Set(telling(note));
  if (said.size === 0) return null;
  const fits = bills
    .map((bill) => ({ bill, shared: telling(bill.name).filter((word) => said.has(word)).length }))
    .filter(({ shared }) => shared > 0)
    .sort((a, b) => b.shared - a.shared);
  for (const { bill } of fits) {
    const due = nextDue(bill, transactions, today);
    // Nobody pays much earlier than that.
    if (due && daysBetween(today, due.day) <= 14) return due;
  }
  return null;
}

export type Urgency = "LATE" | "SOON" | "LATER";
/** Three days are enough to move money to the right wallet. */
export function urgency(day: string, today: string): Urgency {
  const left = daysBetween(today, day);
  return left < 0 ? "LATE" : left <= 3 ? "SOON" : "LATER";
}
export const yearly = (bill: Pick<Bill, "amount" | "rhythm">): number => (bill.rhythm === "MONTH" ? bill.amount * 12 : bill.amount);
export const yearlyTotal = (bills: readonly Bill[]): number => bills.filter((bill) => !bill.paused).reduce((sum, bill) => sum + yearly(bill), 0);
