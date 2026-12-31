"use client";

import { Bar, CartesianGrid, Cell, ComposedChart, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { ReactNode } from "react";
import { useLightTheme } from "@/hooks/use-look";
import { monthName, shortMonth } from "@/lib/money/days";
import { brief, rupiah } from "@/lib/money/format";
import type { Month, Slice } from "@/lib/money/ledger";
import { CATEGORY_NAMES } from "@/lib/money/names";
import { EXPENSE_CATEGORIES, type ExpenseCategory } from "@/lib/money/types";
import type { Point } from "@/lib/report/report";

/** Every category keeps its colour, whatever its rank. The order was checked for colour blindness, and names stand next to every colour. */
const HUES: Record<"dark" | "light", Record<ExpenseCategory, string>> = {
  dark: { FOOD: "#6366f1", TRANSPORT: "#e76624", BILLS: "#00a888", SHOPPING: "#d28e05", HOBBY: "#e24d8b", RESEARCH: "#0aac23", HEALTH: "#9887ef", FAMILY: "#eb6263", OTHER: "#7b869c" },
  light: { FOOD: "#5558e8", TRANSPORT: "#f47230", BILLS: "#00b894", SHOPPING: "#f2a600", HOBBY: "#ee7fac", RESEARCH: "#008a17", HEALTH: "#6a4ce2", FAMILY: "#ec4647", OTHER: "#7b869c" },
};
export const useHues = (): Record<ExpenseCategory, string> => HUES[useLightTheme() ? "light" : "dark"];

const axis = { stroke: "var(--faint)", fontSize: 12, tickLine: false, axisLine: false } as const;
const Note = ({ title, children }: { title: string; children: ReactNode }) => <div className="glass glass-thick rounded-xl px-3.5 py-2.5 text-note shadow-float"><p className="font-semibold">{title}</p><div className="mt-1 space-y-0.5 text-muted">{children}</div></div>;
const Amount = ({ name, value }: { name: string; value: number }) => <p className="flex justify-between gap-5"><span>{name}</span><span data-money className="font-mono text-ink tabular-nums">{rupiah(value)}</span></p>;

/** Expenses carry stripes as well as their colour, because red and green look alike to many people. */
export function MonthsChart({ data, chosen, onChoose }: { data: Month[]; chosen: string; onChoose: (month: string) => void }) {
  return (
    <div data-money className="h-72 [&_.recharts-surface]:outline-none">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 12, right: 4, bottom: 0, left: 0 }} barGap={2} barCategoryGap="26%" accessibilityLayer>
          <defs><pattern id="stripes" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#f43f5e" /><rect width="2" height="6" fill="var(--canvas)" opacity="0.55" /></pattern></defs>
          <CartesianGrid vertical={false} stroke="var(--line)" />
          <XAxis dataKey="month" tickFormatter={shortMonth} {...axis} />
          <YAxis tickFormatter={brief} width={52} {...axis} />
          <Tooltip cursor={{ fill: "var(--raised-2)", opacity: 0.4 }} content={({ active, payload }) => {
            const row = payload?.[0]?.payload as Month | undefined;
            return active && row ? <Note title={monthName(row.month)}><Amount name="Masuk" value={row.income} /><Amount name="Keluar" value={row.expense} /><Amount name="Selisih" value={row.net} /></Note> : null;
          }} />
          <Bar dataKey="income" fill="#10b981" radius={[5, 5, 0, 0]} maxBarSize={30} className="cursor-pointer" onClick={(bar) => onChoose((bar.payload as Month).month)} isAnimationActive={false}>{data.map((row) => <Cell key={row.month} opacity={row.month === chosen ? 1 : 0.62} />)}</Bar>
          <Bar dataKey="expense" fill="url(#stripes)" radius={[5, 5, 0, 0]} maxBarSize={30} className="cursor-pointer" onClick={(bar) => onChoose((bar.payload as Month).month)} isAnimationActive={false}>{data.map((row) => <Cell key={row.month} opacity={row.month === chosen ? 1 : 0.62} />)}</Bar>
          <Line dataKey="net" type="linear" stroke="var(--indigo-ink)" strokeWidth={2} dot={{ r: 4, fill: "var(--indigo-ink)", stroke: "var(--raised)", strokeWidth: 2 }} activeDot={{ r: 5 }} isAnimationActive={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
export const MonthsLegend = () => (
  <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-note text-muted">
    <li className="flex items-center gap-2"><span aria-hidden="true" className="size-3 rounded-[3px] bg-mint" />Masuk</li>
    <li className="flex items-center gap-2"><span aria-hidden="true" className="size-3 rounded-[3px] bg-[repeating-linear-gradient(135deg,#f43f5e_0_3px,var(--canvas)_3px_4.5px)]" />Keluar</li>
    <li className="flex items-center gap-2"><span aria-hidden="true" className="h-0.5 w-4 rounded-full bg-indigo-ink" />Selisih</li>
  </ul>
);

export function Donut({ data, children }: { data: Slice[]; children: ReactNode }) {
  const hues = useHues();
  // Round the ring the categories keep their fixed order, in which neighbours were checked for contrast. The list beside it goes by size.
  const slices = EXPENSE_CATEGORIES.flatMap((category) => data.filter((slice) => slice.category === category));
  return (
    <div className="relative mx-auto size-56 shrink-0 [&_.recharts-surface]:outline-none">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart accessibilityLayer={false}>
          <Pie data={slices} dataKey="amount" nameKey="category" innerRadius="70%" outerRadius="100%" startAngle={90} endAngle={-270} paddingAngle={slices.length > 1 ? 1.5 : 0} cornerRadius={4} stroke="none" isAnimationActive={false}>{slices.map((slice) => <Cell key={slice.category} fill={hues[slice.category]} />)}</Pie>
          <Tooltip content={({ active, payload }) => {
            const slice = payload?.[0]?.payload as Slice | undefined;
            return active && slice ? <Note title={CATEGORY_NAMES[slice.category]}><Amount name="Keluar" value={slice.amount} /></Note> : null;
          }} />
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 grid place-content-center justify-items-center text-center">{children}</div>
    </div>
  );
}

export function VelocityChart({ data, month, before }: { data: Point[]; month: string; before: string }) {
  return (
    <div data-money className="h-64 [&_.recharts-surface]:outline-none">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 12, right: 8, bottom: 0, left: 0 }} accessibilityLayer>
          <CartesianGrid vertical={false} stroke="var(--line)" />
          <XAxis dataKey="date" ticks={[1, 5, 10, 15, 20, 25, 30].filter((date) => date <= data.length)} {...axis} />
          <YAxis tickFormatter={brief} width={52} {...axis} />
          <Tooltip cursor={{ stroke: "var(--line-strong)" }} content={({ active, payload }) => {
            const point = payload?.[0]?.payload as Point | undefined;
            return active && point ? <Note title={`Sampai tanggal ${point.date}`}>{point.now !== null ? <Amount name={shortMonth(month)} value={point.now} /> : null}{point.before !== null ? <Amount name={shortMonth(before)} value={point.before} /> : null}</Note> : null;
          }} />
          <Line dataKey="before" type="stepAfter" stroke="var(--faint)" strokeWidth={2} strokeDasharray="4 5" dot={false} activeDot={{ r: 4 }} isAnimationActive={false} />
          <Line dataKey="now" type="stepAfter" stroke="#6366f1" strokeWidth={2.5} dot={false} activeDot={{ r: 5 }} isAnimationActive={false} connectNulls={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
