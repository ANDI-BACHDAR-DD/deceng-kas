"use client";

import type { CellObject, WorkSheet } from "@e965/xlsx";
import { monthName } from "@/lib/money/days";
import { CATEGORY_NAMES } from "@/lib/money/names";
import type { Report } from "./report";

const RP = '"Rp" #,##0;[Red]-"Rp" #,##0;"Rp" 0';
const text = (v: string): CellObject => ({ t: "s", v });
const money = (v: number, f?: string): CellObject => ({ t: "n", v, z: RP, ...(f ? { f } : {}) });
/** Excel counts days from the end of 1899. Counting in UTC keeps the day the same in every time zone. */
const day = (value: string): CellObject => ({ t: "n", v: Math.round(Date.parse(`${value}T00:00:00Z`) / 86_400_000) + 25_569, z: "dd/mm/yyyy" });
const share = (v: number, f: string): CellObject => ({ t: "n", v, z: "0%", f });
const KIND = { INCOME: "Masuk", EXPENSE: "Keluar", TRANSFER: "Transfer" } as const;

/** A workbook with the month as a list and three pages that add it up. The sums are formulas, so they follow when somebody edits the list. */
export async function reportXlsx(report: Report): Promise<Blob> {
  const { utils, write } = await import("@e965/xlsx");
  const sheet = (rows: (CellObject | null)[][], widths: number[]): WorkSheet => {
    const made: WorkSheet = {};
    rows.forEach((row, r) => row.forEach((cell, c) => {
      if (cell) made[utils.encode_cell({ r, c })] = cell;
    }));
    made["!ref"] = utils.encode_range({ s: { r: 0, c: 0 }, e: { r: Math.max(0, rows.length - 1), c: widths.length - 1 } });
    made["!cols"] = widths.map((wch) => ({ wch }));
    return made;
  };
  const nameOf = new Map(report.wallets.map((line) => [line.wallet.id, line.wallet.name]));
  const wallet = (id: string | null) => (id === null ? "" : (nameOf.get(id) ?? "Dompet terhapus"));
  const last = report.rows.length + 1;
  // Whole ranges of the list, with at least one row, because a range from 2 to 1 would turn round.
  const col = (letter: string) => `Transaksi!$${letter}$2:$${letter}$${Math.max(2, last)}`;
  const sumOf = (kind: string, more = "") => `SUMIFS(${col("E")},${col("B")},"${kind}"${more})`;

  const list = sheet([["Tanggal", "Jenis", "Kategori", "Catatan", "Nominal", "Dompet", "Ke dompet"].map(text), ...report.rows.map((row) => [day(row.day), text(KIND[row.kind]), text(row.category ? CATEGORY_NAMES[row.category] : ""), text(row.note), money(row.amount), text(wallet(row.wallet_id)), text(wallet(row.to_wallet_id))])], [12, 10, 24, 38, 16, 28, 28]);
  list["!autofilter"] = { ref: `A1:G${Math.max(1, last)}` };

  const summary = sheet([
    [text(`Laporan ${monthName(report.month)}`)], [text("Dibuat dengan Deceng Kas")], [],
    [text("Pemasukan"), money(report.income, sumOf("Masuk"))], [text("Pengeluaran"), money(report.expense, sumOf("Keluar"))], [text("Selisih"), money(report.net, "B4-B5")], [],
    [text("Saldo awal semua dompet"), money(report.opening, `SUM(Dompet!B2:B${report.wallets.length + 1})`)], [text("Saldo akhir semua dompet"), money(report.closing, `SUM(Dompet!F2:F${report.wallets.length + 1})`)], [],
    [text("Enam bulan terakhir"), text("Masuk"), text("Keluar"), text("Selisih")],
    ...report.before.map((month, at) => [text(monthName(month.month)), money(month.income), money(month.expense), money(month.net, `B${at + 12}-C${at + 12}`)]), [],
    [text("Transfer antardompet tidak dihitung sebagai pemasukan atau pengeluaran.")],
  ], [32, 18, 18, 18]);

  const kinds = report.spending.length;
  const categories = sheet([
    ["Kategori pengeluaran", "Jumlah", "Bagian"].map(text),
    ...report.spending.map((slice, at) => [text(CATEGORY_NAMES[slice.category]), money(slice.amount, sumOf("Keluar", `,${col("C")},A${at + 2}`)), share(report.expense ? slice.amount / report.expense : 0, `IF(SUM($B$2:$B$${kinds + 1})=0,0,B${at + 2}/SUM($B$2:$B$${kinds + 1}))`)]), [],
    ["Kategori pemasukan", "Jumlah"].map(text),
    ...report.earning.map((slice, at) => [text(CATEGORY_NAMES[slice.category]), money(slice.amount, sumOf("Masuk", `,${col("C")},A${kinds + at + 4}`))]),
  ], [30, 18, 10]);

  const wallets = sheet([
    ["Dompet", "Saldo awal", "Masuk", "Keluar", "Transfer", "Saldo akhir"].map(text),
    ...report.wallets.map((line, at) => {
      const r = at + 2;
      return [text(line.wallet.name), money(line.opening), money(line.income, sumOf("Masuk", `,${col("F")},A${r}`)), money(line.expense, sumOf("Keluar", `,${col("F")},A${r}`)), money(line.moved, `SUMIFS(${col("E")},${col("B")},"Transfer",${col("G")},A${r})-SUMIFS(${col("E")},${col("B")},"Transfer",${col("F")},A${r})`), money(line.closing, `B${r}+C${r}-D${r}+E${r}`)];
    }),
  ], [30, 18, 18, 18, 18, 18]);

  const book = utils.book_new();
  for (const [name, page] of [["Ringkasan", summary], ["Transaksi", list], ["Kategori", categories], ["Dompet", wallets]] as const) utils.book_append_sheet(book, page, name);
  book.Props = { Title: `Laporan ${monthName(report.month)}`, Application: "Deceng Kas" };
  return new Blob([write(book, { bookType: "xlsx", type: "array", compression: true }) as ArrayBuffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}
