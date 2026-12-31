import "fake-indexeddb/auto";
import type { PGlite } from "@electric-sql/pglite";
import { IDBFactory } from "fake-indexeddb";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { paymentId } from "@/lib/money/bills";
import { demoBooks } from "@/lib/money/demo";
import { balances } from "@/lib/money/ledger";
import { TABLES, type Books, type Table, type Transaction } from "@/lib/money/types";
import { VIEWS } from "@/lib/supabase";
import type { Remote, Row } from "@/lib/sync/engine";
import { as, asApi, OTHER, postgres, USER } from "./pg";

/** Two devices with a database each, and the real migrations on a PostgreSQL between them. */
let pg: PGlite;
type Device = { db: typeof import("@/lib/db"); engine: typeof import("@/lib/sync/engine"); sync: () => Promise<import("@/lib/sync/engine").Outcome>; offline: boolean; calls: string[]; books: () => Promise<Books> };
async function device(user = USER): Promise<Device> {
  vi.resetModules();
  globalThis.indexedDB = new IDBFactory();
  const db = await import("@/lib/db");
  const engine = await import("@/lib/sync/engine");
  await db.database("own");
  const made: Device = { db, engine, offline: false, calls: [], sync: () => engine.syncOnce(remote), books: () => db.readBooks("own") };
  const run = async <T>(work: () => Promise<T>): Promise<T> => {
    if (made.offline) throw new TypeError("Failed to fetch");
    try {
      return await work();
    } catch (problem) {
      throw /^2[23]/.test((problem as { code?: string }).code ?? "") ? new engine.Rejected((problem as Error).message) : problem;
    }
  };
  const remote: Remote = {
    hasProfile: () => run(async () => (await as(pg, user, "select id from deceng_kas_profiles")).length === 1),
    makeProfile: () => run(async () => void (await as(pg, user, "insert into deceng_kas_profiles (id, email) values ($1, $2)", [user, `${user}@example.com`]))),
    since: (table, from, skip) => run(async () => (await as(pg, user, `select * from ${VIEWS[table]} where changed_at >= $1 order by changed_at, id limit ${engine.PAGE} offset ${skip}`, [from ?? "-infinity"])).map((row) => asApi(row) as Row)),
    save: (table, rows) => run(async () => {
      made.calls.push(`${table} ${rows.length}`);
      await pg.transaction(async (tx) => {
        await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: user })]);
        await tx.exec("set local role authenticated");
        for (const plain of rows) {
          const row: Record<string, unknown> = { ...plain, owner_id: user };
          const names = Object.keys(row);
          await tx.query(`insert into ${VIEWS[table]} (${names.join(", ")}) values (${names.map((_, at) => `$${at + 1}`).join(", ")}) on conflict (owner_id, id) do update set ${names.filter((name) => name !== "id" && name !== "owner_id").map((name) => `${name} = excluded.${name}`).join(", ")}`, Object.values(row));
        }
      });
    }),
    forget: (table, id, at) => run(async () => void (await as(pg, user, `update ${VIEWS[table]} set deleted_at = $1, updated_at = $1 where id = $2`, [at, id]))),
  };
  return made;
}

const now = new Date();
const today = now.toISOString().slice(0, 10);
const demo = demoBooks(now, today);
const tick = () => new Promise((resolve) => setTimeout(resolve, 5));
const bare = (books: Books) => Object.fromEntries(TABLES.map((table) => [table, (books[table] as { id: string }[]).map((row) => ({ ...row, updated_at: "" })).sort((a, b) => a.id.localeCompare(b.id))]));
const sample = demo.transactions.find((row) => row.kind === "EXPENSE" && row.bill_id === null)!;
const fresh = (more: Partial<Transaction>): Transaction => ({ ...sample, id: crypto.randomUUID(), source: "TYPED", updated_at: new Date().toISOString(), ...more });

beforeAll(async () => {
  pg = await postgres();
});
beforeEach(async () => {
  await pg.exec("delete from deceng_kas.profiles");
});

describe("two devices", () => {
  it("end up with the same books, field by field and rupiah by rupiah, and then stay quiet", async () => {
    const [a, b] = [await device(), await device()];
    await a.db.writeBooks("own", demo, null);
    const rows = TABLES.reduce((sum, table) => sum + demo[table].length, 0);
    expect(await a.sync()).toMatchObject({ sent: rows, rejected: 0 });
    expect(await b.sync()).toMatchObject({ received: rows, sent: 0 });
    const there = await b.books();
    expect(bare(there)).toEqual(bare(demo));
    expect([...balances(there.wallets, there.transactions).values()]).toEqual([...balances(demo.wallets, demo.transactions).values()]);
    await a.sync();
    a.calls.length = b.calls.length = 0;
    expect([await a.sync(), await b.sync()]).toEqual([{ received: 0, sent: 0, rejected: 0 }, { received: 0, sent: 0, rejected: 0 }]);
    expect([...a.calls, ...b.calls]).toEqual([]);
  });
  it("count a bill once when both pay it", async () => {
    const [a, b] = [await device(), await device()];
    await a.db.writeBooks("own", demo, null);
    await a.sync();
    await b.sync();
    const bill = demo.bills[0]!;
    const pay = fresh({ id: paymentId(bill, "2027-02-01"), amount: bill.amount, wallet_id: bill.wallet_id, category: "BILLS", source: "BILL", bill_id: bill.id, bill_due: "2027-02-01" });
    for (const one of [a, b]) await one.db.apply("own", [{ table: "transactions", put: pay }]);
    for (const one of [a, b, a]) await one.sync();
    for (const one of [a, b]) expect((await one.books()).transactions.filter((row) => row.id === pay.id)).toHaveLength(1);
  });
  it("keep the newer of two changes, also when the older one arrives later", async () => {
    const [a, b] = [await device(), await device()];
    await a.db.writeBooks("own", demo, null);
    await a.sync();
    await b.sync();
    const food = demo.budgets[0]!;
    b.offline = true;
    await b.db.apply("own", [{ table: "budgets", put: { ...food, monthly_limit: 1_000_000 } }]);
    await expect(b.sync()).rejects.toThrow("Failed to fetch");
    await tick();
    await a.db.apply("own", [{ table: "budgets", put: { ...food, monthly_limit: 2_000_000 } }]);
    await a.sync();
    b.offline = false;
    for (const one of [b, a, b]) await one.sync();
    for (const one of [a, b]) expect((await one.books()).budgets.find((row) => row.id === "FOOD")?.monthly_limit).toBe(2_000_000);
  });
  it("forget what was deleted, and so does the server", async () => {
    const [a, b] = [await device(), await device()];
    await a.db.writeBooks("own", demo, null);
    const secret = fresh({ note: "Kejutan untuk Ibu", amount: 777_777, day: "2026-12-24" });
    await a.db.apply("own", [{ table: "transactions", put: secret }]);
    await a.sync();
    await b.sync();
    await tick();
    await a.db.apply("own", [{ table: "transactions", drop: secret.id }]);
    for (const one of [a, b]) await one.sync();
    expect((await b.books()).transactions.some((row) => row.id === secret.id)).toBe(false);
    const rest = JSON.stringify(await as(pg, USER, "select amount::text, note, day::text from deceng_kas_transactions where id = $1", [secret.id]));
    for (const word of ["Kejutan", "777777", "2026-12-24"]) expect(rest).not.toContain(word);
  });
  it("bring a deleted entry back when the deletion is undone", async () => {
    const [a, b] = [await device(), await device()];
    await a.db.writeBooks("own", demo, null);
    await a.sync();
    await tick();
    await a.db.apply("own", [{ table: "transactions", drop: sample.id }]);
    await a.sync();
    await tick();
    await a.db.apply("own", [{ table: "transactions", put: sample }]);
    for (const one of [a, b]) await one.sync();
    expect((await b.books()).transactions.find((row) => row.id === sample.id)).toMatchObject({ amount: sample.amount, note: sample.note, day: sample.day });
  });
  it("stop when one of them removes the books from the account, and keep their own copy", async () => {
    const [a, b] = [await device(), await device()];
    await a.db.writeBooks("own", demo, null);
    await a.sync();
    await b.sync();
    await as(pg, USER, "delete from deceng_kas_profiles where id = $1", [USER]);
    await expect(b.sync()).rejects.toBeInstanceOf(b.engine.Wiped);
    expect((await b.books()).transactions).toHaveLength(demo.transactions.length);
    expect(await as(pg, USER, "select 1 from deceng_kas_transactions")).toEqual([]);
  });
  it("move more rows than fit into one answer, and lose nothing that changes on the way", async () => {
    const [a, b] = [await device(), await device()];
    await a.db.writeBooks("own", { ...demo, transactions: Array.from({ length: a.engine.PAGE + 40 }, () => fresh({})) }, null);
    const [first] = (await a.db.pendingChanges()).filter((change) => change.table === "plan");
    await tick();
    await a.db.apply("own", [{ table: "plan", put: { ...demo.plan[0]!, pay_date: 7 } }]);
    await a.db.settle([first!]);
    await a.sync();
    await b.sync();
    const there = await b.books();
    expect(there.transactions).toHaveLength(a.engine.PAGE + 40);
    expect(there.plan[0]!.pay_date).toBe(7);
  }, 90_000);
  it("send nothing about the sample", async () => {
    const a = await device();
    await a.db.writeBooks("demo", demo, today);
    await a.db.apply("demo", [{ table: "transactions", put: fresh({}) }, { table: "transactions", drop: sample.id }]);
    expect(await a.db.pendingChanges()).toEqual([]);
  });
});

describe("the database", () => {
  const all = Object.values(VIEWS);
  it("shows nobody anything without an account, and nobody the books of somebody else", async () => {
    const [a, c] = [await device(), await device(OTHER)];
    await a.db.writeBooks("own", demo, null);
    await a.sync();
    await c.sync();
    for (const view of [...all, "deceng_kas_profiles"]) {
      await expect(as(pg, null, `select * from ${view}`)).rejects.toThrow("permission denied");
      expect((await as(pg, OTHER, `select * from ${view}`)).filter((row) => row.owner_id === USER || row.id === USER)).toEqual([]);
    }
    await as(pg, OTHER, "update deceng_kas_wallets set name = 'x', updated_at = now()");
    await as(pg, OTHER, "delete from deceng_kas_transactions");
    expect(await as(pg, USER, "select 1 from deceng_kas_transactions")).toHaveLength(demo.transactions.length);
    expect(await as(pg, USER, "select 1 from deceng_kas_wallets where name = 'x'")).toEqual([]);
    // Both households have an envelope called FOOD.
    await c.db.writeBooks("own", { ...demo, transactions: [], bills: [], goals: [] }, null);
    expect(await c.sync()).toMatchObject({ rejected: 0 });
  });
  it("refuses an entry in somebody else's name or wallet", async () => {
    const [a, c] = [await device(), await device(OTHER)];
    await a.db.writeBooks("own", demo, null);
    await a.sync();
    await c.sync();
    const put = (user: string, owner: string) => as(pg, user, "insert into deceng_kas_transactions (owner_id, id, kind, amount, wallet_id, category, day, source, created_at, updated_at) values ($1, 'x', 'EXPENSE', 1000, $2, 'FOOD', '2026-12-31', 'FORM', now(), now())", [owner, demo.wallets[0]!.id]);
    await expect(put(OTHER, USER)).rejects.toThrow("row-level security");
    await expect(put(OTHER, OTHER)).rejects.toThrow("foreign key");
  });
  it("holds the same rules as the app", async () => {
    const a = await device();
    await a.db.writeBooks("own", demo, null);
    await a.sync();
    const put = (more: Record<string, unknown>) => {
      const row: Record<string, unknown> = { ...fresh({}), ...more };
      const names = Object.keys(row);
      return as(pg, USER, `insert into deceng_kas_transactions (${names.join(", ")}) values (${names.map((_, at) => `$${at + 1}`).join(", ")})`, Object.values(row));
    };
    await put({});
    for (const wrong of [{ amount: 0 }, { amount: -5 }, { kind: "INCOME" }, { kind: "TRANSFER" }, { kind: "TRANSFER", category: null, to_wallet_id: sample.wallet_id }, { to_wallet_id: demo.wallets[1]!.id }, { category: "SALARY" }, { category: null }]) await expect(put(wrong), JSON.stringify(wrong)).rejects.toThrow(/check constraint/);
  });
  it("turns every table's rows into something the app accepts again", async () => {
    const a = await device();
    await a.db.writeBooks("own", demo, null);
    await a.sync();
    for (const table of TABLES as readonly Table[]) for (const row of await as(pg, USER, `select * from ${VIEWS[table]} limit 5`)) expect(a.engine.incoming(table, asApi(row) as Row)?.row, `${table} ${JSON.stringify(row)}`).toBeTruthy();
  });
});
