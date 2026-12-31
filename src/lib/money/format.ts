const whole = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });
const one = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 });

/** Rp 12.450.000. The minus stands before the currency, as on a bank statement. */
export const rupiah = (amount: number): string => `${amount < 0 ? "-" : ""}Rp ${whole.format(Math.abs(amount))}`;
export const digits = (amount: number): string => whole.format(amount);
/** For axes and tight places: 28 rb, 1,2 jt. Rounded, so never for a sum that somebody checks. */
export function brief(amount: number): string {
  const size = Math.abs(amount);
  const sign = amount < 0 ? "-" : "";
  if (size >= 999_950_000) return `${sign}${one.format(size / 1e9)} M`;
  if (size >= 999_500) return `${sign}${one.format(size / 1e6)} jt`;
  if (size >= 1000) return `${sign}${whole.format(size / 1000)} rb`;
  return `${sign}${whole.format(size)}`;
}
export const percent = (part: number, all: number): number => (all <= 0 ? 0 : Math.round((part / all) * 100));
