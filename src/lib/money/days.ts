/** Days are text, YYYY-MM-DD. Counting happens in UTC, where every day has 24 hours. */
const pad = (value: number) => String(value).padStart(2, "0");
const stamp = (day: string) => Date.parse(`${day}T00:00:00Z`);
const DAY = 86_400_000;

/** The day on the clock of this device. */
export const dayOf = (date: Date): string => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
export const addDays = (day: string, count: number): string => new Date(stamp(day) + count * DAY).toISOString().slice(0, 10);
export const daysBetween = (from: string, to: string): number => Math.round((stamp(to) - stamp(from)) / DAY);
export const monthOf = (day: string): string => day.slice(0, 7);
export const addMonths = (month: string, count: number): string => {
  const [year, number] = month.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(year, number - 1 + count, 1)).toISOString().slice(0, 7);
};
export const lengthOf = (month: string): number => {
  const [year, number] = month.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(year, number, 0)).getUTCDate();
};
/** The 31st of a short month is its last day. */
export const dateIn = (month: string, date: number): string => `${month}-${pad(Math.min(date, lengthOf(month)))}`;

/** From one payday up to the day before the next. */
export type Cycle = { start: string; /** The next payday, which already belongs to the following cycle. */ next: string; length: number };
export function cycleOf(day: string, payDate: number): Cycle {
  const month = monthOf(day);
  const here = dateIn(month, payDate);
  const start = day >= here ? here : dateIn(addMonths(month, -1), payDate);
  const next = dateIn(addMonths(monthOf(start), 1), payDate);
  return { start, next, length: daysBetween(start, next) };
}
export const daysOf = ({ start, length }: Cycle): string[] => Array.from({ length }, (_, at) => addDays(start, at));

const text = (options: Intl.DateTimeFormatOptions) => {
  const format = new Intl.DateTimeFormat("id-ID", { ...options, timeZone: "UTC" });
  return (day: string) => format.format(stamp(day));
};
export const longDay = text({ weekday: "long", day: "numeric", month: "long" });
export const shortDay = text({ day: "numeric", month: "short" });
export const fullDay = text({ day: "numeric", month: "long", year: "numeric" });
export const weekday = text({ weekday: "short" });
export const monthName = (month: string): string => text({ month: "long", year: "numeric" })(`${month}-01`);
export const shortMonth = (month: string): string => text({ month: "short" })(`${month}-01`);
/** "Hari ini", "Kemarin", otherwise the date. */
export function sayDay(day: string, today: string): string {
  const away = daysBetween(day, today);
  return away === 0 ? "Hari ini" : away === 1 ? "Kemarin" : away === -1 ? "Besok" : longDay(day);
}
export function sayDue(day: string, today: string): string {
  const left = daysBetween(today, day);
  return left === 0 ? "hari ini" : left === 1 ? "besok" : left > 1 ? `${left} hari lagi` : left === -1 ? "lewat sehari" : `lewat ${-left} hari`;
}
