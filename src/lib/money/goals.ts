import { addMonths, dateIn, daysBetween, lengthOf, monthOf } from "./days";
import type { Goal, Transaction } from "./types";

export const savedFor = (goal: Goal, transactions: readonly Transaction[]): number => goal.saved_before + transactions.reduce((sum, row) => (row.goal_id === goal.id && row.kind === "TRANSFER" ? sum + row.amount : sum), 0);

/** Whole months from one day to the next, counted up: whoever has six weeks can put something aside twice. */
export function monthsUntil(today: string, target: string): number {
  if (target <= today) return 0;
  let count = 0;
  const date = Number(today.slice(8));
  while (dateIn(addMonths(monthOf(today), count), date) < target) count += 1;
  return count;
}

export type Pace = {
  saved: number;
  missing: number;
  percent: number;
  /** Null without a date, and zero once the date has passed. */
  months: number | null;
  /** What to put aside every month to be there in time, rounded up to whole thousands. */
  monthly: number | null;
  /** What was put aside in a month on average lately. Null when there is too little to tell. */
  recent: number | null;
  /** The month in which the goal is reached at that pace. */
  arrives: string | null;
  state: "REACHED" | "ON_TIME" | "BEHIND" | "LATE" | "OPEN";
};

const WINDOW = 90;
export function pace(goal: Goal, transactions: readonly Transaction[], today: string): Pace {
  const saved = savedFor(goal, transactions);
  const missing = Math.max(0, goal.target_amount - saved);
  const months = goal.target_day === null ? null : monthsUntil(today, goal.target_day);
  const monthly = missing === 0 || months === null || months === 0 ? null : Math.ceil(missing / months / 1000) * 1000;
  const own = transactions.filter((row) => row.goal_id === goal.id && row.day <= today && daysBetween(row.day, today) < WINDOW);
  const first = own.reduce((day, row) => (row.day < day ? row.day : day), today);
  // Less than a month of saving says nothing about a pace.
  const span = Math.max(1, Math.round((daysBetween(first, today) + 1) / 30));
  const recent = daysBetween(first, today) < 25 ? null : Math.round(own.reduce((sum, row) => sum + row.amount, 0) / span);
  const arrives = missing > 0 && recent ? addMonths(monthOf(today), Math.min(1200, Math.ceil(missing / recent))) : null;
  const state = missing === 0 ? "REACHED" : months === 0 ? "LATE" : monthly === null ? "OPEN" : recent === null ? "OPEN" : recent >= monthly ? "ON_TIME" : "BEHIND";
  return { saved, missing, percent: Math.min(100, Math.floor((saved / goal.target_amount) * 100)), months, monthly, recent, arrives, state };
}
/** The last day of a month some months away, as a start for the date field. */
export const endOfMonth = (today: string, months: number): string => {
  const month = addMonths(monthOf(today), months);
  return dateIn(month, lengthOf(month));
};
