import { describe, expect, it } from "vitest";
import { billFor, dueDays, dues, nextDue, paymentId, urgency, yearly, yearlyTotal } from "@/lib/money/bills";
import { addDays, cycleOf, daysBetween, dateIn, sayDue } from "@/lib/money/days";
import { DEMO_BALANCES, demoBooks } from "@/lib/money/demo";
import { envelopes, level } from "@/lib/money/envelopes";
import { brief, rupiah } from "@/lib/money/format";
import { monthsUntil, pace } from "@/lib/money/goals";
import { balances, byCategory, flow, months, within } from "@/lib/money/ledger";
import { safeToSpend, strip } from "@/lib/money/safe";
import { SCHEMAS, TABLES, type Bill, type Books, type Goal, type Transaction, type Wallet } from "@/lib/money/types";

const stamps = { created_at: "2026-01-01T00:00:00.000Z", updated_at: "2026-01-01T00:00:00.000Z" };
const wallet = (id: string, opening_balance: number, more: Partial<Wallet> = {}): Wallet => ({ id, name: id, kind: "BANK", colour: "indigo", opening_balance, sort: 0, archived: false, ...stamps, ...more });
let count = 0;
const entry = (kind: Transaction["kind"], amount: number, day: string, more: Partial<Transaction> = {}): Transaction => ({ id: `t${(count += 1)}`, kind, amount, wallet_id: "a", to_wallet_id: null, category: kind === "INCOME" ? "SALARY" : kind === "EXPENSE" ? "FOOD" : null, note: "", day, source: "TYPED", bill_id: null, bill_due: null, goal_id: null, ...stamps, ...more });
const bill = (amount: number, due_date: number, more: Partial<Bill> = {}): Bill => ({ id: `b${due_date}`, name: "Internet", amount, category: "BILLS", wallet_id: "a", rhythm: "MONTH", due_date, due_month: null, starts_on: "2026-12-01", paused: false, ...stamps, ...more });
const books = (more: Partial<Books>): Books => ({ wallets: [wallet("a", 10_000_000)], transactions: [], budgets: [], bills: [], goals: [], plan: [{ id: "plan", pay_date: 1, ...stamps }], ...more });

describe("the pay cycle", () => {
  it.each([
    ["2026-12-31", 25, "2026-12-25", "2027-01-25", 31], ["2026-12-24", 25, "2026-11-25", "2026-12-25", 30], ["2026-12-25", 25, "2026-12-25", "2027-01-25", 31], ["2026-12-31", 1, "2026-12-01", "2027-01-01", 31],
    // The 31st in short months, and across a leap day.
    ["2027-02-27", 31, "2027-01-31", "2027-02-28", 28], ["2027-02-28", 31, "2027-02-28", "2027-03-31", 31], ["2028-02-29", 30, "2028-02-29", "2028-03-30", 30], ["2028-03-01", 29, "2028-02-29", "2028-03-29", 29],
  ])("%s with payday on the %i", (day, pay, start, next, length) => expect(cycleOf(day, pay)).toEqual({ start, next, length }));
  it("puts every day of ten years into exactly one cycle", () => {
    for (const pay of [1, 15, 28, 29, 30, 31]) for (let day = "2024-01-01"; day < "2034-01-01"; day = addDays(day, 1)) {
      const { start, next, length } = cycleOf(day, pay);
      if (!(start <= day && day < next && length >= 28 && length <= 31 && cycleOf(next, pay).start === next)) throw new Error(`${day} ${pay} ${start} ${next}`);
    }
  });
});

describe("balances", () => {
  const wallets = [wallet("a", 1_000_000), wallet("b", 50_000)];
  it("count from what was there, and a transfer changes both wallets and no total", () => {
    const rows = [entry("INCOME", 500_000, "2026-12-01"), entry("EXPENSE", 28_000, "2026-12-02"), entry("TRANSFER", 200_000, "2026-12-03", { to_wallet_id: "b" })];
    expect(Object.fromEntries(balances(wallets, rows))).toEqual({ a: 1_272_000, b: 250_000 });
    expect(flow(rows)).toEqual({ income: 500_000, expense: 28_000 });
    expect(byCategory(rows)).toEqual([{ category: "FOOD", amount: 28_000 }]);
  });
  it("leave money where it is when it is only set aside for a goal", () => expect(balances(wallets, [entry("TRANSFER", 300_000, "2026-12-03", { to_wallet_id: "a", goal_id: "g" })]).get("a")).toBe(1_000_000));
  it("stay exact over a hundred thousand entries", () => {
    const rows = Array.from({ length: 100_000 }, (_, at) => entry(at % 2 ? "INCOME" : "EXPENSE", 33_333 + (at % 7), "2026-12-01"));
    const expected = rows.reduce((sum, row) => sum + BigInt(row.kind === "INCOME" ? row.amount : -row.amount), 1_000_000n);
    expect(BigInt(balances(wallets, rows).get("a")!)).toBe(expected);
  });
  it("sum up by month, with empty months in between", () => {
    const rows = [entry("INCOME", 100, "2026-10-31"), entry("EXPENSE", 40, "2026-12-01")];
    expect(months(rows, "2026-12", 3)).toEqual([{ month: "2026-10", income: 100, expense: 0, net: 100 }, { month: "2026-11", income: 0, expense: 0, net: 0 }, { month: "2026-12", income: 0, expense: 40, net: -40 }]);
  });
});

describe("safe to spend", () => {
  // Payday on the 1st, 3.1 million for 31 days.
  const base = (more: Partial<Books> = {}) => books({ budgets: [{ id: "FOOD", monthly_limit: 3_100_000, ...stamps }], ...more });
  it("shares the budget over the days until payday", () => expect(safeToSpend(base(), "2026-12-01")).toMatchObject({ daysLeft: 31, allowance: 100_000, left: 100_000, status: "ON_TRACK", limitedBy: "BUDGET" }));
  it("takes bills that are still open out first", () => {
    const with_ = base({ bills: [bill(620_000, 20)] });
    expect(safeToSpend(with_, "2026-12-01")).toMatchObject({ billsOpen: 620_000, allowance: 80_000 });
  });
  it("doesn't change when a bill is paid as planned, today or earlier", () => {
    const one = bill(620_000, 20);
    const paid = entry("EXPENSE", 620_000, "2026-12-01", { id: paymentId(one, "2026-12-20"), category: "BILLS", bill_id: one.id, bill_due: "2026-12-20" });
    const [open, done] = [base({ bills: [one] }), base({ bills: [one], transactions: [paid] })].map((each) => safeToSpend(each, "2026-12-01"));
    expect(done).toMatchObject({ allowance: open!.allowance, spentToday: 0, billsOpen: 0, left: open!.left });
  });
  it("rises tomorrow after a cheap day and falls after an expensive one", () => {
    const cheap = base({ transactions: [entry("EXPENSE", 10_000, "2026-12-01")] });
    const dear = base({ transactions: [entry("EXPENSE", 400_000, "2026-12-01")] });
    expect(safeToSpend(cheap, "2026-12-01")).toMatchObject({ allowance: 100_000, left: 90_000, tomorrow: 103_000, status: "ON_TRACK" });
    expect(safeToSpend(cheap, "2026-12-02").allowance).toBe(103_000);
    expect(safeToSpend(dear, "2026-12-01")).toMatchObject({ allowance: 100_000, left: -300_000, tomorrow: 90_000, status: "OVERSPENT" });
    expect(safeToSpend(dear, "2026-12-02").allowance).toBe(90_000);
  });
  it("warns from 80 percent of the day on", () => {
    const at = (amount: number) => safeToSpend(base({ transactions: [entry("EXPENSE", amount, "2026-12-01")] }), "2026-12-01").status;
    expect([79_999, 80_000, 100_000, 100_001].map(at)).toEqual(["ON_TRACK", "CAUTION", "CAUTION", "OVERSPENT"]);
  });
  it("never promises money that isn't there, and leaves savings alone", () => {
    const poor = base({ wallets: [wallet("a", 310_000), wallet("s", 50_000_000, { kind: "SAVINGS" })] });
    expect(safeToSpend(poor, "2026-12-01")).toMatchObject({ cash: 310_000, limitedBy: "CASH", allowance: 10_000 });
    expect(safeToSpend(base({ wallets: [wallet("a", 0)] }), "2026-12-01")).toMatchObject({ allowance: 0, left: 0, status: "OVERSPENT" });
  });
  it("works from the wallets when there is no budget yet", () => expect(safeToSpend(books({}), "2026-12-01")).toMatchObject({ limitedBy: "CASH", allowance: 322_580 }));
  it("ends at the last day before payday, with nothing for tomorrow", () => {
    const last = safeToSpend(base({ transactions: [entry("EXPENSE", 3_000_000, "2026-12-10")] }), "2026-12-31");
    expect(last).toMatchObject({ daysLeft: 1, allowance: 100_000, tomorrow: null });
  });
  it("still counts a bill that is late from before payday", () => expect(safeToSpend(base({ bills: [bill(310_000, 28, { starts_on: "2026-11-01" })] }), "2026-12-01").billsOpen).toBe(620_000));
  it("adds up: whoever spends exactly the allowance every day has never more than a day's rounding left, and never less than nothing", () => {
    let state = base({ bills: [bill(333_333, 12)] });
    for (let day = "2026-12-01"; day < "2027-01-01"; day = addDays(day, 1)) {
      const { allowance } = safeToSpend(state, day);
      const rows = allowance > 0 ? [entry("EXPENSE", allowance, day)] : [];
      if (day === "2026-12-12") rows.push(entry("EXPENSE", 333_333, day, { id: paymentId(state.bills[0]!, day), category: "BILLS", bill_id: state.bills[0]!.id, bill_due: day }));
      state = { ...state, transactions: [...state.transactions, ...rows] };
    }
    const rest = 3_100_000 - flow(state.transactions).expense;
    expect(rest).toBe(0);
  });
  it("draws one pill for each day", () => {
    const days = strip(base({ transactions: [entry("EXPENSE", 40_000, "2026-12-03")] }), "2026-12-05");
    expect(days).toHaveLength(31);
    expect(days.filter((day) => day.when === "PAST")).toHaveLength(4);
    expect(days[2]).toEqual({ day: "2026-12-03", when: "PAST", spent: 40_000 });
  });
});

describe("envelopes", () => {
  it.each([[0, "GOOD"], [749_999, "GOOD"], [750_000, "NEAR"], [999_999, "NEAR"], [1_000_000, "FULL"], [1_200_000, "FULL"]] as const)("%i of a million is %s", (spent, expected) => expect(level(spent, 1_000_000)).toBe(expected));
  it("shows spending without an envelope too, and nothing from before payday", () => {
    const state = books({ budgets: [{ id: "FOOD", monthly_limit: 100_000, ...stamps }], transactions: [entry("EXPENSE", 60_000, "2026-12-02"), entry("EXPENSE", 5_000, "2026-12-02", { category: "HEALTH" }), entry("EXPENSE", 99_000, "2026-11-30")] });
    expect(envelopes(state, "2026-12-05")).toEqual([{ category: "FOOD", limit: 100_000, spent: 60_000, left: 40_000, level: "GOOD" }, { category: "HEALTH", limit: null, spent: 5_000, left: -5_000, level: "GOOD" }]);
  });
});

describe("bills", () => {
  it("fall on the last day of short months and return to the 31st afterwards", () => expect(dueDays(bill(1, 31, { starts_on: "2027-01-01" }), "2027-01-01", "2027-06-01")).toEqual(["2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30", "2027-05-31"]));
  it("come once a year when they are yearly", () => {
    const tax = bill(1_200_000, 29, { rhythm: "YEAR", due_month: 2, starts_on: "2026-01-01" });
    expect(dueDays(tax, "2026-01-01", "2029-01-01")).toEqual(["2026-02-28", "2027-02-28", "2028-02-29"]);
    expect([yearly(tax), yearly(bill(100_000, 5)), yearlyTotal([tax, bill(100_000, 5), bill(900_000, 6, { paused: true })])]).toEqual([1_200_000, 1_200_000, 2_400_000]);
  });
  it("move on once they are paid, and stay when they are late", () => {
    const one = bill(100_000, 10);
    expect(nextDue(one, [], "2026-12-15")!.day).toBe("2026-12-10");
    const paid = entry("EXPENSE", 100_000, "2026-12-15", { bill_id: one.id, bill_due: "2026-12-10", category: "BILLS" });
    expect(nextDue(one, [paid], "2026-12-15")!.day).toBe("2027-01-10");
    expect(dues([one], [paid], "2026-12-01", "2027-02-01").map((due) => due.paid !== null)).toEqual([true, false]);
    expect(nextDue({ ...one, paused: true }, [], "2026-12-15")).toBeNull();
  });
  it("are recognised in what somebody writes, but only when they are due", () => {
    const list = [bill(275_000, 7, { id: "pln", name: "Listrik PLN" }), bill(350_000, 2, { id: "net", name: "Internet rumah" }), bill(150_000, 22, { id: "bpjs", name: "BPJS Kesehatan" })];
    const found = (note: string, rows: Transaction[] = []) => billFor(note, list.map((row) => ({ ...row, starts_on: "2026-12-31" })), rows, "2026-12-31")?.bill.id ?? null;
    expect([found("Listrik"), found("Tagihan internet"), found("BPJS"), found("Kopi"), found("Belanja rumah"), found("")]).toEqual(["pln", "net", null, null, null, null]);
    expect(found("Listrik", [entry("EXPENSE", 275_000, "2026-12-31", { bill_id: "pln", bill_due: "2027-01-07", category: "BILLS" })])).toBeNull();
  });
  it("warn three days ahead", () => {
    expect(["2026-12-30", "2026-12-31", "2027-01-03", "2027-01-04"].map((day) => urgency(day, "2026-12-31"))).toEqual(["LATE", "SOON", "SOON", "LATER"]);
    expect(["2026-12-29", "2026-12-31", "2027-01-01", "2027-01-05"].map((day) => sayDue(day, "2026-12-31"))).toEqual(["lewat 2 hari", "hari ini", "besok", "5 hari lagi"]);
  });
});

describe("goals", () => {
  const goal: Goal = { id: "g", name: "Zurich", icon: "plane", target_amount: 12_000_000, target_day: "2027-12-31", wallet_id: "s", saved_before: 0, done: false, ...stamps };
  const saving = (amount: number, day: string) => entry("TRANSFER", amount, day, { to_wallet_id: "s", goal_id: "g" });
  it.each([["2026-12-31", "2027-12-31", 12], ["2026-12-31", "2027-01-01", 1], ["2026-12-31", "2027-02-28", 2], ["2026-12-31", "2027-03-01", 3], ["2026-12-31", "2026-12-31", 0], ["2026-12-15", "2027-01-15", 1]])("from %s to %s there are %i times to save", (from, to, expected) => expect(monthsUntil(from, to)).toBe(expected));
  it("says how much a month needs, rounded so that it is enough", () => {
    expect(pace(goal, [], "2026-12-31")).toMatchObject({ saved: 0, monthly: 1_000_000, state: "OPEN", recent: null });
    const odd = pace({ ...goal, target_amount: 10_000_001 }, [], "2026-12-31");
    expect(odd.monthly! * 12).toBeGreaterThanOrEqual(10_000_001);
  });
  it("compares that with what was really saved", () => {
    const rows = [saving(1_000_000, "2026-11-01"), saving(1_000_000, "2026-12-01")];
    expect(pace(goal, rows, "2026-12-31")).toMatchObject({ saved: 2_000_000, missing: 10_000_000, percent: 16, monthly: 834_000, recent: 1_000_000, state: "ON_TIME", arrives: "2027-10" });
    expect(pace({ ...goal, target_day: "2027-03-31" }, rows, "2026-12-31").state).toBe("BEHIND");
    expect(pace({ ...goal, target_day: "2026-12-01" }, rows, "2026-12-31")).toMatchObject({ state: "LATE", monthly: null });
    expect(pace({ ...goal, saved_before: 10_000_000 }, rows, "2026-12-31")).toMatchObject({ state: "REACHED", percent: 100, monthly: null });
  });
  it("never shows 100 percent before it is true", () => expect(pace({ ...goal, saved_before: 11_999_999 }, [], "2026-12-31").percent).toBe(99));
});

describe("the demo", () => {
  it("fits together on every day of two years", () => {
    for (let day = "2026-01-01"; day < "2028-01-01"; day = addDays(day, 1)) {
      const demo = demoBooks(new Date(`${day}T05:00:00Z`), day);
      const sums = Object.fromEntries(balances(demo.wallets, demo.transactions));
      if (JSON.stringify(sums) !== JSON.stringify(DEMO_BALANCES)) throw new Error(`${day}: ${JSON.stringify(sums)}`);
      const cycle = cycleOf(day, demo.plan[0]!.pay_date);
      const here = within(demo.transactions, cycle.start, cycle.next).length;
      const safe = safeToSpend(demo, day);
      const problems = [
        here < 24 || here > 26 ? `${here} entries` : "", safe.status !== "ON_TRACK" ? safe.status : "", safe.allowance < 120_000 || safe.allowance > 320_000 ? `allowance ${safe.allowance}` : "",
        demo.wallets.some((row) => row.opening_balance < 0) ? "a wallet began below zero" : "", demo.transactions.some((row) => row.day > day) ? "an entry from the future" : "", new Set(demo.transactions.map((row) => row.id)).size !== demo.transactions.length ? "an id twice" : "",
        daysBetween(day, nextDue(demo.bills[0]!, demo.transactions, day)!.day) > 3 ? `internet ${nextDue(demo.bills[0]!, demo.transactions, day)!.day}` : "",
      ].filter(Boolean);
      if (problems.length > 0) throw new Error(`${day}: ${problems.join(", ")}`);
    }
  });
  it("never lets a wallet go below zero on the way", () => {
    const demo = demoBooks(new Date("2026-12-31T05:00:00Z"), "2026-12-31");
    for (let day = "2026-07-01"; day <= "2026-12-31"; day = addDays(day, 1)) for (const [id, amount] of balances(demo.wallets, demo.transactions.filter((row) => row.day <= day))) if (amount < 0) throw new Error(`${id} ${day} ${amount}`);
  });
  it("passes the same checks as typed entries", () => {
    const demo = demoBooks(new Date("2026-12-31T05:00:00Z"), "2026-12-31");
    for (const table of TABLES) for (const row of demo[table]) expect(SCHEMAS[table].safeParse(row).error).toBeUndefined();
  });
});

it("writes rupiah the Indonesian way", () => {
  expect([12_450_000, 0, -28_000].map(rupiah)).toEqual(["Rp 12.450.000", "Rp 0", "-Rp 28.000"]);
  expect([950, 28_000, 999_499, 999_500, 1_250_000, 12_000_000, 1_500_000_000, -45_000].map(brief)).toEqual(["950", "28 rb", "999 rb", "1 jt", "1,3 jt", "12 jt", "1,5 M", "-45 rb"]);
  expect(dateIn("2027-02", 31)).toBe("2027-02-28");
});
