import { APICallError } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { describe, expect, it } from "vitest";
import { limiter } from "@/lib/ai/limit";
import { imageType, LONGEST, reasonOf, scanReceipt } from "@/lib/ai/scan-receipt";
import { SAMPLES } from "@/lib/scan/samples";
import { ReceiptReading, toScan, twinOf } from "@/lib/scan/shape";
import type { Transaction } from "@/lib/money/types";

const wallets = [{ id: "bca", name: "Bank BCA", kind: "BANK" }, { id: "gopay", name: "GoPay & QRIS", kind: "EWALLET" }, { id: "cash", name: "Tunai / Dompet", kind: "CASH" }] as const;
const now = new Date("2026-12-31T05:00:00Z");
const base = SAMPLES[0]!.reading;
const scan = (more: Partial<ReceiptReading> = {}) => toScan({ ...base, ...more }, wallets, now, "gopay");

describe("from a receipt to an entry", () => {
  it("reads the three samples without a doubt, and their lines add up", () => {
    expect(SAMPLES.map(({ reading }) => toScan(ReceiptReading.parse(reading), wallets, now, "gopay"))).toMatchObject([
      { draft: { amount: 87_400, category: "SHOPPING", wallet_id: "cash", day: "2026-12-30", note: "Minimarket Contoh" }, check: "MATCHES", doubts: [] },
      { draft: { amount: 46_000, category: "FOOD", wallet_id: "gopay", day: "2026-12-29" }, check: "NOTHING", doubts: [] },
      { draft: { amount: 277_500, category: "BILLS", wallet_id: "bca", day: "2026-12-20" }, check: "MATCHES", doubts: [] },
    ]);
  });
  it("notices when a digit was misread, by adding up", () => expect(scan({ total: 81_400 })).toMatchObject({ check: "DIFFERS", sum: 87_400 }));
  it("names what is missing instead of filling it in", () => {
    expect(scan({ total: null })).toMatchObject({ draft: { amount: null }, check: "NOTHING", doubts: ["AMOUNT"] });
    expect(scan({ payment: null })).toMatchObject({ draft: { wallet_id: "gopay" }, doubts: ["WALLET"] });
    expect(scan({ payment: "Mandiri" }).doubts).toEqual(["WALLET"]);
  });
  it.each([[null, "DAY"], ["2027-01-02", "DAY"], ["2026-02-30", "DAY"], ["30/12/2026", "DAY"], ["2016-12-30", "DAY_OLD"]] as const)("doubts the day %s", (day, doubt) => expect(scan({ day })).toMatchObject({ doubts: [doubt], draft: { day: doubt === "DAY" ? "2026-12-31" : day! } }));
  it("writes received money as income", () => expect(scan({ direction: "IN" }).draft).toMatchObject({ kind: "INCOME", category: "OTHER_INCOME" }));
  it("finds an entry that was typed before", () => {
    const row = { id: "x", kind: "EXPENSE", amount: 87_400, day: "2026-12-31" } as Transaction;
    expect(twinOf(scan().draft, [row])).toBe(row);
    expect(twinOf(scan().draft, [{ ...row, day: "2027-01-02" }, { ...row, amount: 87_500 }, { ...row, kind: "INCOME" }])).toBeNull();
  });
});

const model = (text: string, seen: string[] = [], forms: unknown[] = []) => new MockLanguageModelV4({
  doGenerate: async (options) => {
    seen.push(JSON.stringify(options.prompt));
    if (options.responseFormat?.type === "json") forms.push(options.responseFormat.schema);
    return { content: [{ type: "text", text }], finishReason: { unified: "stop", raw: "stop" }, usage: { inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 }, outputTokens: { total: 1, text: 1, reasoning: 0 } }, warnings: [] };
  },
});
const always = () => true;
const own = { host: "kas.test", "sec-fetch-site": "same-origin", origin: "https://kas.test" };
const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 6, 7, 8]);
const photo = (body: Uint8Array, headers: Record<string, string> = {}) => new Request("https://kas.test/api/ai/scan-receipt", { method: "POST", headers: { ...own, "content-type": "image/jpeg", ...headers }, body: new Uint8Array(body) });

describe("the server route", () => {
  it("returns the fields, and the model gets the picture and the rule not to guess", async () => {
    const seen: string[] = [];
    const response = await scanReceipt(photo(JPEG), model(JSON.stringify(base), seen), always);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(base);
    expect(seen[0]).toContain("image/jpeg");
    expect(seen[0]).toContain("Never work out a total");
  });
  it("asks with a form that has no limits, because Google refuses a long list with limits inside", async () => {
    const forms: unknown[] = [];
    await scanReceipt(photo(JPEG), model(JSON.stringify(base), [], forms), always);
    expect(JSON.stringify(forms[0])).toContain("merchant");
    expect(JSON.stringify(forms[0])).not.toMatch(/max(imum|Length|Items)|min(imum|Length|Items)|exclusive|pattern/i);
  });
  it("checks the answer afterwards: a long name is cut, an impossible amount is refused", async () => {
    const answer = async (more: object) => scanReceipt(photo(JPEG), model(JSON.stringify({ ...base, ...more })), always);
    expect(((await (await answer({ merchant: "Toko ".repeat(40) })).json()) as ReceiptReading).merchant).toHaveLength(80);
    expect((await answer({ items: [{ name: "Beras", quantity: 1, amount: -5 }] })).status).toBe(502);
    expect((await answer({ total: 9e15 })).status).toBe(502);
  });
  it.each([
    ["another site", JPEG, { "sec-fetch-site": "cross-site" }, 403], ["another origin", JPEG, { origin: "https://evil.test" }, 403], ["a broken origin", JPEG, { origin: "null" }, 403],
    ["a PDF that calls itself a photo", new TextEncoder().encode("%PDF-1.7 ........"), {}, 415], ["nothing", new Uint8Array(), {}, 415], ["a file that is too large", JPEG, { "content-length": String(LONGEST + 1) }, 413],
  ])("refuses %s before it costs anything", async (_, body, headers, status) => {
    const seen: string[] = [];
    expect((await scanReceipt(photo(body, headers as Record<string, string>), model("{}", seen), always)).status).toBe(status);
    expect(seen).toEqual([]);
  });
  it("says so when it is switched off, asked too often, or broken", async () => {
    expect((await scanReceipt(photo(JPEG), null, always)).status).toBe(503);
    expect((await scanReceipt(photo(JPEG), model("{}"), () => false)).status).toBe(429);
    expect((await scanReceipt(photo(JPEG), model("not json"), always)).status).toBe(502);
    expect((await scanReceipt(photo(JPEG), model(JSON.stringify({ ...base, total: -5 })), always)).status).toBe(502);
    expect((await scanReceipt(photo(JPEG), model(JSON.stringify({ ...base, total: 28.5 })), always)).status).toBe(502);
  });
  it("logs why Google refused, but never a key", () => {
    const refused = (statusCode: number, message: string) => reasonOf(new APICallError({ message, statusCode, url: "", requestBodyValues: {} }));
    const key = `AIza${"x1Y-".repeat(9)}`;
    expect(refused(403, `Consumer 'api_key:${key}' has been suspended.`)).toBe("403 Consumer 'api_key:[removed]' has been suspended.");
    expect(reasonOf(new TypeError("private"))).toBe("TypeError");
  });
  it("knows pictures by their first bytes", () => {
    expect([JPEG, Uint8Array.from([0x89, 0x50, 0x4e, 0x47]), new TextEncoder().encode("RIFF....WEBP"), new TextEncoder().encode("GIF89a")].map(imageType)).toEqual(["image/jpeg", "image/png", "image/webp", null]);
  });
  it("counts each visitor for an hour, and all of them for a day", () => {
    const allow = limiter(2, 1000, 5, 10_000);
    expect([allow("a", 0), allow("a", 1), allow("a", 2), allow("b", 3)]).toEqual([true, true, false, true]);
    expect([allow("a", 1500), allow("c", 1600), allow("d", 1700), allow("d", 12_000)]).toEqual([true, true, false, true]);
  });
});
