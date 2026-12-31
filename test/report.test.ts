import { readFileSync, writeFileSync } from "node:fs";
import { read, utils } from "@e965/xlsx";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { fromBackup, toBackup } from "@/lib/backup";
import { addMonths } from "@/lib/money/days";
import { demoBooks } from "@/lib/money/demo";
import { balances } from "@/lib/money/ledger";
import { freshBooks, untouched } from "@/lib/money/start";
import type { Transaction } from "@/lib/money/types";
import { reportPdf } from "@/lib/report/pdf";
import { reportOf, velocity } from "@/lib/report/report";
import { reportXlsx } from "@/lib/report/xlsx";

const today = "2026-12-31";
const now = new Date("2026-12-31T05:00:00Z");
const books = demoBooks(now, today);
const keep = (name: string, bytes: Uint8Array) => process.env.KEEP && writeFileSync(`${process.env.KEEP}/${name}`, bytes);
beforeAll(() => {
  vi.stubGlobal("fetch", async (path: string) => new Response(new Uint8Array(readFileSync(new URL(`../public${path}`, import.meta.url)))));
});

describe("a month", () => {
  it("balances to the rupiah for every wallet, and one month begins where the last one ended", () => {
    let closing: Map<string, number> | null = null;
    for (let month = "2026-06"; month <= "2026-12"; month = addMonths(month, 1)) {
      const report = reportOf(books, month);
      for (const line of report.wallets) {
        expect(line.opening + line.income - line.expense + line.moved).toBe(line.closing);
        if (closing) expect(line.opening).toBe(closing.get(line.wallet.id));
      }
      // Transfers cancel out, so only income and expenses change the whole.
      expect(report.wallets.reduce((sum, line) => sum + line.moved, 0)).toBe(0);
      expect(report.opening + report.net).toBe(report.closing);
      expect(report.spending.reduce((sum, slice) => sum + slice.amount, 0)).toBe(report.expense);
      closing = new Map(report.wallets.map((line) => [line.wallet.id, line.closing]));
    }
    expect(closing).toEqual(balances(books.wallets, books.transactions));
  });
  it("runs through to the last day, and the line of this month ends today", () => {
    const points = velocity(books, "2026-12", "2026-12-20");
    expect(points).toHaveLength(31);
    expect(points[19]!.now).toBeGreaterThan(0);
    expect(points[20]!.now).toBeNull();
    expect(points[30]!.before).toBe(reportOf(books, "2026-11").expense);
    expect(velocity(books, "2026-12", today)[30]!.now).toBe(reportOf(books, "2026-12").expense);
  });
});

describe("the Excel file", () => {
  it("holds numbers and dates as numbers and dates, and the same sums as the page", async () => {
    const report = reportOf(books, "2026-12");
    const bytes = new Uint8Array(await (await reportXlsx(report)).arrayBuffer());
    keep("report.xlsx", bytes);
    const book = read(bytes, { cellDates: false });
    expect(book.SheetNames).toEqual(["Ringkasan", "Transaksi", "Kategori", "Dompet"]);
    const list = utils.sheet_to_json<unknown[]>(book.Sheets.Transaksi!, { header: 1 });
    expect(list).toHaveLength(report.rows.length + 1);
    expect(typeof list[1]![0] === "number" && typeof list[1]![4] === "number").toBe(true);
    // 46023 is the first of January 2026.
    expect(list.slice(1).map((row) => (row[0] as number) - 46_023)).toEqual(report.rows.map((row) => Math.round((Date.parse(row.day) - Date.parse("2026-01-01")) / 86_400_000)));
    expect([4, 5, 6, 8, 9].map((row) => book.Sheets.Ringkasan![`B${row}`]!.v)).toEqual([report.income, report.expense, report.net, report.opening, report.closing]);
  });
  it("keeps a note that looks like a formula as text", async () => {
    const row = { ...books.transactions.find((entry) => entry.kind === "EXPENSE")!, id: "x", note: '=HYPERLINK("http://evil.test")', day: "2026-12-31" };
    const book = read(new Uint8Array(await (await reportXlsx(reportOf({ ...books, transactions: [row] }, "2026-12"))).arrayBuffer()));
    expect(book.Sheets.Transaksi!.D2).toMatchObject({ t: "s", v: row.note });
    expect(book.Sheets.Transaksi!.D2!.f).toBeUndefined();
  });
  it("works for a month without entries", async () => {
    const bytes = new Uint8Array(await (await reportXlsx(reportOf(freshBooks(now, () => crypto.randomUUID()), "2026-12"))).arrayBuffer());
    keep("empty.xlsx", bytes);
    expect(read(bytes).SheetNames).toHaveLength(4);
  });
});

describe("the PDF", () => {
  const pages = (bytes: Uint8Array) => (new TextDecoder("latin1").decode(bytes).match(/\/Type \/Page\b(?!s)/g) ?? []).length;
  const make = async (transactions: Transaction[], name: string) => {
    const bytes = new Uint8Array(await (await reportPdf(reportOf({ ...books, transactions }, "2026-12"), today)).arrayBuffer());
    keep(name, bytes);
    return pages(bytes);
  };
  it("fits a usual month on a few pages and goes on for a busy one", async () => {
    expect(await make(books.transactions, "report.pdf")).toBeLessThanOrEqual(3);
    const row = books.transactions.find((entry) => entry.kind === "EXPENSE")!;
    expect(await make(Array.from({ length: 300 }, (_, at) => ({ ...row, id: `r${at}`, day: "2026-12-05", note: at % 9 ? `Belanja ${at}` : "Catatan yang panjang sekali dengan banyak kata supaya harus dilipat ke baris berikutnya 🙂" })), "long.pdf")).toBeGreaterThan(6);
    expect(await make([], "empty.pdf")).toBe(1);
  });
});

describe("a backup", () => {
  it("comes back exactly as it was", () => {
    const back = fromBackup(toBackup(books, now))!;
    expect(back.made).toBe(now.toISOString());
    expect(back.books).toEqual(books);
  });
  it.each([
    ["something else", "{}"], ["no JSON", "halo"], ["another app", JSON.stringify({ app: "x", version: 1, made: now.toISOString(), books })],
    ["an entry with half a rupiah", toBackup({ ...books, transactions: [{ ...books.transactions[0]!, amount: 0.5 }] }, now)], ["an entry of an unknown wallet", toBackup({ ...books, transactions: [{ ...books.transactions[0]!, wallet_id: "gone" }] }, now)], ["no wallets", toBackup({ ...books, wallets: [] }, now)],
  ])("refuses %s", (_, text) => expect(fromBackup(text)).toBeNull());
  it("knows books that nobody has written in", () => {
    const fresh = freshBooks(now, () => crypto.randomUUID());
    expect(untouched(fresh)).toBe(true);
    expect(untouched({ ...fresh, wallets: fresh.wallets.map((wallet) => ({ ...wallet, opening_balance: 5 })) })).toBe(false);
    expect(untouched(books)).toBe(false);
  });
});
