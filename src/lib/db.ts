"use client";

import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import { TABLES, type Books, type RowOf, type Table, type Transaction } from "./money/types";

/** The sample and your own money live in two databases, so trying things out can never touch real books. */
export type Space = "demo" | "own";
export type Change = { key: string; table: Table; id: string; /** When it happened, on the clock of this device. */ at: string; gone: boolean };

interface KasDB extends DBSchema {
  wallets: { key: string; value: RowOf<"wallets"> };
  transactions: { key: string; value: Transaction };
  budgets: { key: string; value: RowOf<"budgets"> };
  bills: { key: string; value: RowOf<"bills"> };
  goals: { key: string; value: RowOf<"goals"> };
  plan: { key: string; value: RowOf<"plan"> };
  /** What this device changed and hasn't sent yet. Only the real books have any, and it is kept without an account too. */
  changes: { key: string; value: Change };
  settings: { key: string; value: string };
}
export type Kas = IDBPDatabase<KasDB>;
type Put = { put(value: unknown): Promise<unknown> };

const open = new Map<Space, Promise<Kas>>();
export function database(space: Space): Promise<Kas> {
  let db = open.get(space);
  if (!db) {
    db = openDB<KasDB>(`deceng-kas-${space}`, 1, {
      upgrade(fresh) {
        for (const table of TABLES) fresh.createObjectStore(table, { keyPath: "id" });
        fresh.createObjectStore("changes", { keyPath: "key" });
        fresh.createObjectStore("settings");
      },
      // A newer version of the app in another tab wants to change the database. Letting go here keeps it from waiting forever.
      blocking: (_current, _blocked, event) => {
        (event.target as IDBDatabase | null)?.close();
        open.delete(space);
      },
      terminated: () => open.delete(space),
    });
    db.catch(() => open.delete(space));
    open.set(space, db);
  }
  return db;
}

export async function readBooks(space: Space): Promise<Books> {
  const tx = (await database(space)).transaction(TABLES);
  const [wallets, transactions, budgets, bills, goals, plan] = await Promise.all([tx.objectStore("wallets").getAll(), tx.objectStore("transactions").getAll(), tx.objectStore("budgets").getAll(), tx.objectStore("bills").getAll(), tx.objectStore("goals").getAll(), tx.objectStore("plan").getAll()]);
  await tx.done;
  const first = (a: { created_at: string; id: string }, b: { created_at: string; id: string }) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id);
  return { wallets: wallets.sort((a, b) => a.sort - b.sort || first(a, b)), transactions, budgets, bills: bills.sort(first), goals: goals.sort(first), plan };
}

const changed = (table: Table, id: string, gone = false, at = new Date().toISOString()): Change => ({ key: `${table}:${id}`, table, id, at, gone });

/** Replaces everything in one transaction: either all of the books are there afterwards, or nothing has changed. */
export async function writeBooks(space: Space, books: Books, seededOn: string | null): Promise<void> {
  const tx = (await database(space)).transaction([...TABLES, "changes", "settings"], "readwrite");
  const work: Promise<unknown>[] = [];
  for (const table of TABLES) {
    const store = tx.objectStore(table);
    const kept = new Set<string>(books[table].map((row) => row.id));
    if (space === "own") for (const id of await store.getAllKeys()) if (!kept.has(id)) work.push(tx.objectStore("changes").put(changed(table, id, true)));
    work.push(store.clear());
    for (const row of books[table]) {
      work.push((store as unknown as Put).put(row));
      if (space === "own") work.push(tx.objectStore("changes").put(changed(table, row.id)));
    }
  }
  work.push(seededOn === null ? tx.objectStore("settings").delete("seeded_on") : tx.objectStore("settings").put(seededOn, "seeded_on"));
  await Promise.all([...work, tx.done]);
}
export async function seededOn(space: Space): Promise<string | null> {
  return (await (await database(space)).get("settings", "seeded_on")) ?? null;
}

export type Edit = { [T in Table]: { table: T; put: RowOf<T> } | { table: T; drop: string } }[Table];
/** Writes several rows and notes that they have to be sent, all of them or none. A sentence with four purchases is one edit. */
export async function apply(space: Space, edits: readonly Edit[]): Promise<void> {
  const tx = (await database(space)).transaction([...TABLES, "changes"], "readwrite");
  const work: Promise<unknown>[] = [];
  for (const edit of edits) {
    const store = tx.objectStore(edit.table);
    const id = "put" in edit ? edit.put.id : edit.drop;
    work.push("put" in edit ? (store as unknown as Put).put(edit.put) : store.delete(id));
    if (space === "own") work.push(tx.objectStore("changes").put(changed(edit.table, id, !("put" in edit))));
  }
  await Promise.all([...work, tx.done]);
}

/* Below: what the optional sync needs. It only ever touches the real books. */

export const pendingChanges = async (): Promise<Change[]> => (await database("own")).getAll("changes");

/** Notes everything as not sent yet, for the first meeting with an account. Each row keeps the time of its last change. */
export async function markAll(): Promise<void> {
  const tx = (await database("own")).transaction([...TABLES, "changes"], "readwrite");
  const changes = tx.objectStore("changes");
  const waiting = new Set(await changes.getAllKeys());
  for (const table of TABLES) for (const row of await tx.objectStore(table).getAll()) if (!waiting.has(`${table}:${row.id}`)) await changes.put(changed(table, row.id, false, row.updated_at));
  await tx.done;
}

/** Takes changes off the list once they arrived, unless the same row changed again in the meantime. */
export async function settle(sent: readonly Change[]): Promise<void> {
  const tx = (await database("own")).transaction("changes", "readwrite");
  for (const { key, at } of sent) if ((await tx.store.get(key))?.at === at) await tx.store.delete(key);
  await tx.done;
}

export type Incoming = { table: Table; id: string; at: string; /** Null when it was removed elsewhere. */ row: RowOf<Table> | null };
const alike = (a: object, b: object): boolean => {
  const text = (value: object) => JSON.stringify(Object.entries(value).filter(([key]) => key !== "updated_at").sort(([one], [other]) => one.localeCompare(other)));
  return text(a) === text(b);
};
/** Brings in what other devices changed, and counts what is really new here. Whatever this device changed later, and hasn't sent, stays. */
export async function merge(incoming: readonly Incoming[]): Promise<number> {
  const tx = (await database("own")).transaction([...TABLES, "changes"], "readwrite");
  const changes = tx.objectStore("changes");
  let applied = 0;
  for (const entry of incoming) {
    const own = await changes.get(`${entry.table}:${entry.id}`);
    if (own && Date.parse(own.at) >= Date.parse(entry.at)) continue;
    if (own) await changes.delete(own.key);
    const store = tx.objectStore(entry.table);
    const before = await store.get(entry.id);
    if (entry.row) await (store as unknown as Put).put(entry.row);
    else await store.delete(entry.id);
    if (before && entry.row ? !alike(before, entry.row) : Boolean(before) !== Boolean(entry.row)) applied += 1;
  }
  await tx.done;
  return applied;
}

/** Empties the books of this device without telling an account about it. */
export async function clearOwn(): Promise<void> {
  const tx = (await database("own")).transaction([...TABLES, "changes", "settings"], "readwrite");
  await Promise.all([...TABLES.map((name) => tx.objectStore(name).clear()), tx.objectStore("changes").clear(), tx.objectStore("settings").clear(), tx.done]);
}

export async function readSetting(key: string): Promise<string | null> {
  return (await (await database("own")).get("settings", key)) ?? null;
}
export async function writeSetting(key: string, value: string | null): Promise<void> {
  const db = await database("own");
  if (value === null) await db.delete("settings", key);
  else await db.put("settings", value, key);
}
