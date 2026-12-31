import { addDays, addMonths, cycleOf, dateIn, monthOf } from "./days";
import { balances } from "./ledger";
import { dueDays, paymentId } from "./bills";
import type { Bill, Books, Category, Transaction, Wallet } from "./types";

const id = (group: number, at: number) => `${String(group).padStart(8, "0")}-0000-4000-8000-${String(at).padStart(12, "0")}`;
export const DEMO = { bca: id(1, 1), gopay: id(1, 2), cash: id(1, 3), savings: id(1, 4), zurich: id(4, 1), emergency: id(4, 2) } as const;
/** What the wallets hold on the day on which somebody opens the demo. */
export const DEMO_BALANCES = { [DEMO.bca]: 14_250_000, [DEMO.gopay]: 840_000, [DEMO.cash]: 350_000, [DEMO.savings]: 28_500_000 } as const;

type Entry = [back: number, note: string, category: Category, amount: number, wallet: keyof typeof DEMO];
/** Spending of the current pay cycle, counted back from today. With salary, bills and transfers it makes 25 entries. */
const NOW: Entry[] = [
  [0, "Kopi susu", "FOOD", 28_000, "gopay"], [0, "Makan siang gudeg", "FOOD", 32_000, "cash"],
  [1, "Pertamax", "TRANSPORT", 50_000, "gopay"], [1, "Nasi goreng", "FOOD", 24_000, "cash"],
  [2, "Belanja mingguan", "SHOPPING", 286_500, "bca"],
  [3, "Fotokopi jurnal", "RESEARCH", 37_000, "cash"], [4, "Ngopi sambil bimbingan", "FOOD", 64_000, "gopay"],
  [5, "Buku metode penelitian", "RESEARCH", 185_000, "bca"], [6, "Bakso malam", "FOOD", 27_000, "cash"],
  [7, "Gel lari dan kaus kaki", "HOBBY", 142_000, "gopay"], [8, "KRL ke Solo", "TRANSPORT", 16_000, "gopay"],
  [9, "Sabun, sampo, odol", "SHOPPING", 78_500, "gopay"], [10, "Makan bareng teman", "FOOD", 96_000, "gopay"],
  [11, "Servis motor", "TRANSPORT", 165_000, "bca"], [12, "Vitamin dan obat flu", "HEALTH", 54_000, "gopay"],
  [13, "Daftar trail run 15K", "HOBBY", 275_000, "bca"], [14, "Sarapan soto", "FOOD", 18_000, "cash"],
  [15, "Sedekah", "FAMILY", 100_000, "bca"],
];
/** What a month before looked like, by day of the cycle. The numbers move a little from month to month. */
const BEFORE: [day: number, note: string, category: Category, amount: number, wallet: keyof typeof DEMO][] = [
  [1, "Belanja bulanan", "SHOPPING", 640_000, "bca"], [2, "Makan malam keluarga", "FOOD", 215_000, "bca"], [3, "Pertamax", "TRANSPORT", 55_000, "gopay"], [5, "Kopi dan roti", "FOOD", 48_000, "gopay"], [6, "Sedekah", "FAMILY", 100_000, "bca"],
  [8, "Makan sepekan", "FOOD", 345_000, "gopay"], [10, "Buku dan alat tulis", "RESEARCH", 160_000, "bca"], [12, "Pertamax", "TRANSPORT", 55_000, "gopay"], [14, "Makan sepekan", "FOOD", 368_000, "bca"], [16, "Perlengkapan lari", "HOBBY", 310_000, "bca"],
  [18, "Belanja mingguan", "SHOPPING", 295_000, "bca"], [20, "Makan sepekan", "FOOD", 352_000, "bca"], [22, "Ojek dan parkir", "TRANSPORT", 87_000, "gopay"], [24, "Obat dan vitamin", "HEALTH", 65_000, "bca"], [26, "Nonton", "HOBBY", 90_000, "gopay"], [27, "Makan sepekan", "FOOD", 331_000, "bca"],
];
const FACTORS = [1.04, 0.92, 1.12, 0.97, 1.08, 1];
const thousands = (amount: number) => Math.round(amount / 1000) * 1000;

/**
 * The invented books of somebody in Yogyakarta, written anew around the current day, so that the demo never looks abandoned.
 * Payday was 16 days ago, which leaves something to see in every month.
 */
export function demoBooks(now: Date, today: string): Books {
  const pay_date = Math.min(28, Number(addDays(today, -16).slice(8)));
  const cycle = cycleOf(today, pay_date);
  const since = `${dateIn(addMonths(monthOf(cycle.start), -5), pay_date)}`;
  const stamp = (day: string, order: number) => new Date(Date.parse(`${day}T02:00:00.000Z`) + order * 60_000).toISOString();
  const early = { created_at: stamp(since, 0), updated_at: stamp(since, 0) };

  const wallets: Wallet[] = [
    { id: DEMO.bca, name: "Bank BCA", kind: "BANK", colour: "indigo", opening_balance: 0, sort: 0, archived: false, ...early },
    { id: DEMO.gopay, name: "GoPay & QRIS", kind: "EWALLET", colour: "cyan", opening_balance: 0, sort: 1, archived: false, ...early },
    { id: DEMO.cash, name: "Tunai / Dompet", kind: "CASH", colour: "mint", opening_balance: 0, sort: 2, archived: false, ...early },
    { id: DEMO.savings, name: "Tabungan Studi S3 & Darurat", kind: "SAVINGS", colour: "violet", opening_balance: 0, sort: 3, archived: false, ...early },
  ];

  const away = (days: number) => Number(addDays(today, days).slice(8));
  const bill = (at: number, name: string, amount: number, category: Bill["category"], wallet: keyof typeof DEMO, due_date: number): Bill => ({ id: id(3, at), name, amount, category, wallet_id: DEMO[wallet], rhythm: "MONTH", due_date, due_month: null, starts_on: since, paused: false, ...early });
  const bills = [
    bill(1, "Internet rumah", 350_000, "BILLS", "bca", away(2)), bill(2, "Listrik PLN", 275_000, "BILLS", "gopay", away(7)),
    bill(3, "BPJS Kesehatan", 150_000, "BILLS", "bca", away(-9)), bill(4, "Langganan AI", 329_000, "BILLS", "bca", away(-3)),
  ];

  const transactions: Transaction[] = [];
  let order = 0;
  const put = (row: Pick<Transaction, "kind" | "amount" | "wallet_id" | "category" | "note" | "day"> & Partial<Transaction>) => {
    order += 1;
    const at = stamp(row.day, order % 600);
    transactions.push({ id: id(2, order), to_wallet_id: null, source: "DEMO", bill_id: null, bill_due: null, goal_id: null, created_at: at, updated_at: at, ...row });
  };
  const move = (day: string, amount: number, from: keyof typeof DEMO, to: keyof typeof DEMO, note: string, goal_id: string | null = null) => put({ kind: "TRANSFER", amount, wallet_id: DEMO[from], to_wallet_id: DEMO[to], category: null, note, day, goal_id });

  FACTORS.slice(0, 5).forEach((factor, index) => {
    const start = dateIn(addMonths(monthOf(cycle.start), index - 5), pay_date);
    put({ kind: "INCOME", amount: 7_000_000, wallet_id: DEMO.bca, category: "SALARY", note: "Gajian", day: start });
    if (index % 2 === 1) put({ kind: "INCOME", amount: 1_500_000, wallet_id: DEMO.bca, category: "BUSINESS", note: "Proyek freelance", day: addDays(start, 9) });
    move(addDays(start, 1), 1_500_000, "bca", "savings", "Menabung untuk Zurich", DEMO.zurich);
    move(addDays(start, 1), 500_000, "bca", "savings", "Menabung dana darurat", DEMO.emergency);
    move(addDays(start, 2), 1_000_000, "bca", "gopay", "Transfer antardompet");
    for (const [day, note, category, amount, wallet] of BEFORE) put({ kind: "EXPENSE", amount: thousands(amount * factor), wallet_id: DEMO[wallet], category, note, day: addDays(start, day) });
  });
  for (const row of bills) for (const due of dueDays(row, since, today)) put({ id: paymentId(row, due), kind: "EXPENSE", amount: row.amount, wallet_id: row.wallet_id, category: row.category, note: row.name, day: due, bill_id: row.id, bill_due: due });
  put({ kind: "INCOME", amount: 7_000_000, wallet_id: DEMO.bca, category: "SALARY", note: "Gajian", day: cycle.start });
  move(addDays(cycle.start, 1), 1_500_000, "bca", "savings", "Menabung untuk Zurich", DEMO.zurich);
  move(addDays(cycle.start, 1), 500_000, "bca", "savings", "Menabung dana darurat", DEMO.emergency);
  move(addDays(cycle.start, 1), 700_000, "bca", "gopay", "Transfer antardompet");
  move(addDays(cycle.start, 2), 300_000, "bca", "cash", "Tarik tunai");
  for (const [back, note, category, amount, wallet] of NOW.toReversed()) put({ kind: "EXPENSE", amount, wallet_id: DEMO[wallet], category, note, day: addDays(today, -back) });

  // Every wallet begins with whatever makes it end at the amount above.
  const sums = balances(wallets, transactions);
  for (const wallet of wallets) wallet.opening_balance = DEMO_BALANCES[wallet.id]! - sums.get(wallet.id)!;
  const saved = (goal: string) => transactions.reduce((sum, row) => (row.goal_id === goal ? sum + row.amount : sum), 0);
  const limit = (category: "FOOD" | "TRANSPORT" | "BILLS" | "SHOPPING" | "HOBBY" | "RESEARCH", monthly_limit: number) => ({ id: category, monthly_limit, ...early });
  return {
    wallets, transactions, bills,
    budgets: [limit("FOOD", 1_800_000), limit("TRANSPORT", 500_000), limit("BILLS", 1_200_000), limit("SHOPPING", 1_300_000), limit("HOBBY", 450_000), limit("RESEARCH", 200_000)],
    goals: [
      { id: DEMO.zurich, name: "Persiapan studi di Zurich", icon: "plane", target_amount: 45_000_000, target_day: dateIn(addMonths(monthOf(today), 14), 1), wallet_id: DEMO.savings, saved_before: 17_500_000 - saved(DEMO.zurich), done: false, ...early },
      { id: DEMO.emergency, name: "Dana darurat 6 bulan", icon: "shield", target_amount: 30_000_000, target_day: null, wallet_id: DEMO.savings, saved_before: 11_000_000 - saved(DEMO.emergency), done: false, ...early },
    ],
    plan: [{ id: "plan", pay_date, created_at: now.toISOString(), updated_at: now.toISOString() }],
  };
}
