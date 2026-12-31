"use client";

import { digits, rupiah } from "@/lib/money/format";
import { parseAmount } from "@/lib/parse/amount";
import { Field } from "./field";

/** Sets the dots while somebody types digits, and leaves "28rb" alone. */
const tidy = (text: string): string => {
  const bare = text.replace(/^rp\s*/i, "");
  return /^[\d.\s]+$/.test(bare) ? digits(Number(bare.replace(/\D/g, "").slice(0, 13) || 0)) : text;
};
export const readField = (text: string): number | null => (text.trim() === "0" ? 0 : parseAmount(text));

/** An amount in rupiah. "28.000" and "28rb" are both fine. */
export function AmountField({ label, value, onChange, hint, problem, autoFocus }: { label: string; value: string; onChange: (value: string) => void; hint?: string; problem?: string; autoFocus?: boolean }) {
  const read = readField(value);
  const spelled = /\p{L}/u.test(value) && read !== null ? rupiah(read) : undefined;
  return <Field label={label} value={value} autoFocus={autoFocus} inputMode="numeric" autoComplete="off" placeholder="0" problem={problem} hint={spelled ?? hint} onChange={(event) => onChange(event.target.value === "" ? "" : tidy(event.target.value))} className="font-mono tabular-nums" />;
}
export const toField = (amount: number): string => digits(amount);
