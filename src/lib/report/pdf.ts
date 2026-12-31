"use client";

import type { jsPDF as JsPdf } from "jspdf";
import { fullDay, monthName, shortDay, shortMonth } from "@/lib/money/days";
import { brief, percent, rupiah } from "@/lib/money/format";
import { CATEGORY_NAMES } from "@/lib/money/names";
import type { Report } from "./report";

type Colour = [number, number, number];
const INK: Colour = [14, 19, 35];
const SOFT: Colour = [84, 94, 118];
const LINE: Colour = [214, 219, 232];
const PALE: Colour = [244, 246, 251];
const INDIGO: Colour = [79, 82, 224];
const MINT: Colour = [16, 185, 129];
const CORAL: Colour = [225, 60, 92];
const MARGIN = 16;
const WIDTH = 210 - MARGIN * 2;

let fonts: Promise<[string, string]> | null = null;
/** Inter from this site, so that names in any Latin spelling print as they were typed. The service worker keeps it for offline use. */
function loadFonts(): Promise<[string, string]> {
  fonts ??= Promise.all(["regular", "bold"].map(async (weight) => {
    const response = await fetch(`/fonts/inter-${weight}.ttf`);
    if (!response.ok) throw new Error("The font for the PDF could not be loaded.");
    const bytes = new Uint8Array(await response.arrayBuffer());
    let text = "";
    for (let at = 0; at < bytes.length; at += 32_768) text += String.fromCharCode(...bytes.subarray(at, at + 32_768));
    return btoa(text);
  })).then(([regular, bold]): [string, string] => [regular!, bold!]).catch((problem: unknown) => {
    fonts = null;
    throw problem;
  });
  return fonts;
}
/** Emoji and other signs that the font lacks would print as boxes. */
const printable = (text: string) => text.replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, "").replace(/\s+/g, " ").trim();

/** A statement on A4: the month in three figures, six months as bars, where the money went, every wallet, and every entry. */
export async function reportPdf(report: Report, today: string): Promise<Blob> {
  const [{ jsPDF }, { autoTable }, [regular, bold]] = await Promise.all([import("jspdf"), import("jspdf-autotable"), loadFonts()]);
  const pdf: JsPdf = new jsPDF({ unit: "mm", format: "a4", compress: true });
  for (const [style, data] of [["normal", regular], ["bold", bold]] as const) {
    pdf.addFileToVFS(`inter-${style}.ttf`, data);
    pdf.addFont(`inter-${style}.ttf`, "Inter", style);
  }
  pdf.setProperties({ title: `Laporan keuangan ${monthName(report.month)}`, creator: "Deceng Kas" });
  const write = (text: string, x: number, y: number, { size = 10, heavy = false, colour = INK, align = "left" }: { size?: number; heavy?: boolean; colour?: Colour; align?: "left" | "right" | "center" } = {}) => {
    pdf.setFont("Inter", heavy ? "bold" : "normal").setFontSize(size).setTextColor(...colour).text(printable(text), x, y, { align });
  };

  write("Laporan keuangan", MARGIN, 24, { size: 11, colour: SOFT });
  write(monthName(report.month), MARGIN, 34, { size: 24, heavy: true });
  write(`Dibuat ${fullDay(today)} dengan Deceng Kas`, 210 - MARGIN, 24, { size: 9, colour: SOFT, align: "right" });

  let y = 44;
  const third = WIDTH / 3;
  pdf.setFillColor(...PALE).roundedRect(MARGIN, y, WIDTH, 25, 3, 3, "F");
  ([["Masuk", report.income], ["Keluar", report.expense], [report.net >= 0 ? "Bisa disisihkan" : "Kurang", report.net]] as const).forEach(([name, amount], at) => {
    write(name, MARGIN + 6 + at * third, y + 9, { size: 9, colour: SOFT });
    write(rupiah(amount), MARGIN + 6 + at * third, y + 18, { size: 14, heavy: true, colour: at === 2 && report.net < 0 ? CORAL : INK });
  });
  y += 35;

  // Six months. Expenses are drawn as outlines, so that the two can be told apart on a black and white print.
  write("Enam bulan terakhir", MARGIN, y, { size: 11, heavy: true });
  pdf.setFillColor(...MINT).rect(210 - MARGIN - 43, y - 2.8, 3, 3, "F");
  write("masuk", 210 - MARGIN - 38.5, y, { size: 8.5, colour: SOFT });
  pdf.setDrawColor(...CORAL).setLineWidth(0.5).rect(210 - MARGIN - 22, y - 2.8, 3, 3, "S");
  write("keluar", 210 - MARGIN - 17.5, y, { size: 8.5, colour: SOFT });
  y += 7;
  const height = 36;
  const top = Math.max(1, ...report.before.flatMap((month) => [month.income, month.expense]));
  const step = WIDTH / report.before.length;
  report.before.forEach((month, at) => {
    const x = MARGIN + at * step + step / 2;
    const [one, two] = [(month.income / top) * height, (month.expense / top) * height];
    if (one > 0) pdf.setFillColor(...MINT).rect(x - 9, y + 4 + height - one, 8.4, one, "F");
    if (two > 0.6) pdf.setDrawColor(...CORAL).setLineWidth(0.5).rect(x + 0.9, y + 4 + height - two + 0.25, 7.9, two - 0.25, "S");
    if (month.income > 0) write(brief(month.income), x - 4.8, y + 2.8 + height - one, { size: 7, colour: SOFT, align: "center" });
    if (month.expense > 0) write(brief(month.expense), x + 4.9, y + 2.8 + height - two, { size: 7, colour: SOFT, align: "center" });
    write(shortMonth(month.month), x, y + height + 9, { size: 8.5, heavy: month.month === report.month, align: "center" });
  });
  pdf.setDrawColor(...LINE).setLineWidth(0.3).line(MARGIN, y + 4 + height, 210 - MARGIN, y + 4 + height);
  y += height + 20;

  if (report.spending.length > 0) {
    write("Ke mana uangnya pergi", MARGIN, y, { size: 11, heavy: true });
    y += 7;
    const most = report.spending[0]!.amount;
    for (const slice of report.spending) {
      write(CATEGORY_NAMES[slice.category], MARGIN, y + 1, { size: 9.5 });
      pdf.setFillColor(...PALE).roundedRect(MARGIN + 48, y - 2, 72, 3.4, 1.7, 1.7, "F");
      pdf.setFillColor(...INDIGO).roundedRect(MARGIN + 48, y - 2, Math.max(3.4, (slice.amount / most) * 72), 3.4, 1.7, 1.7, "F");
      write(rupiah(slice.amount), 210 - MARGIN - 14, y + 1, { size: 9.5, align: "right" });
      write(`${percent(slice.amount, report.expense)}%`, 210 - MARGIN, y + 1, { size: 9.5, colour: SOFT, align: "right" });
      y += 7;
    }
    y += 6;
  }

  const look = { styles: { font: "Inter", fontSize: 8.5, cellPadding: { top: 1.55, bottom: 1.55, left: 1.5, right: 1.5 }, textColor: INK, lineColor: LINE, lineWidth: 0, overflow: "linebreak" as const }, headStyles: { font: "Inter", fontStyle: "bold" as const, fillColor: [255, 255, 255] as Colour, textColor: SOFT, lineWidth: { bottom: 0.4 } }, bodyStyles: { lineWidth: { bottom: 0.15 } }, theme: "plain" as const, margin: { left: MARGIN, right: MARGIN, top: 18, bottom: 20 }, rowPageBreak: "avoid" as const };
  const right = { halign: "right" as const };
  const heading = (title: string, room: number) => {
    if (y + room > 277) {
      pdf.addPage();
      y = 22;
    }
    write(title, MARGIN, y, { size: 11, heavy: true });
    y += 3;
  };
  const after = () => ((pdf as JsPdf & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y) + 12;

  heading("Dompet", 14 + report.wallets.length * 7);
  autoTable(pdf, {
    ...look, startY: y, head: [["Dompet", "Saldo awal", "Masuk", "Keluar", "Transfer", "Saldo akhir"]],
    body: report.wallets.map((line) => [printable(line.wallet.name), rupiah(line.opening), rupiah(line.income), rupiah(line.expense), rupiah(line.moved), rupiah(line.closing)]),
    foot: [["Semua", rupiah(report.opening), rupiah(report.income), rupiah(report.expense), rupiah(report.wallets.reduce((sum, line) => sum + line.moved, 0)), rupiah(report.closing)]],
    footStyles: { font: "Inter", fontStyle: "bold", fillColor: [255, 255, 255], textColor: INK, lineWidth: 0 }, showFoot: "lastPage", columnStyles: { 0: { cellWidth: 44 }, 1: right, 2: right, 3: right, 4: right, 5: { ...right, fontStyle: "bold" } },
    didParseCell: ({ section, column, cell }) => { if (section !== "body" && column.index > 0) cell.styles.halign = "right"; },
  });
  y = after();

  const nameOf = new Map(report.wallets.map((line) => [line.wallet.id, line.wallet.name]));
  heading(`Semua transaksi, ${report.rows.length}`, 30);
  if (report.rows.length === 0) write("Tidak ada catatan di bulan ini.", MARGIN, y + 5, { size: 9.5, colour: SOFT });
  else autoTable(pdf, {
    ...look, startY: y, head: [["Tanggal", "Catatan", "Kategori", "Dompet", "Nominal"]],
    body: report.rows.map((row) => [shortDay(row.day), printable(row.note) || "-", row.category ? CATEGORY_NAMES[row.category] : "Transfer", printable(row.kind === "TRANSFER" ? `${nameOf.get(row.wallet_id) ?? "?"} ke ${nameOf.get(row.to_wallet_id ?? "") ?? "?"}` : (nameOf.get(row.wallet_id) ?? "?")), row.kind === "EXPENSE" ? rupiah(-row.amount) : row.kind === "INCOME" ? `+${rupiah(row.amount)}` : rupiah(row.amount)]),
    columnStyles: { 0: { cellWidth: 17 }, 1: { cellWidth: 56 }, 2: { cellWidth: 38 }, 3: { cellWidth: 39 }, 4: { ...right, cellWidth: 28 } },
    didParseCell: ({ section, column, cell }) => { if (section === "head" && column.index === 4) cell.styles.halign = "right"; },
  });

  const pages = pdf.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    pdf.setPage(page);
    write("Dari catatan pribadi, bukan rekening koran bank. Transfer antardompet tidak dihitung sebagai pemasukan atau pengeluaran.", MARGIN, 288, { size: 7.5, colour: SOFT });
    write(`${page} dari ${pages}`, 210 - MARGIN, 288, { size: 7.5, colour: SOFT, align: "right" });
  }
  return pdf.output("blob");
}
