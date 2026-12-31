import * as db from "@/lib/db";
import { SCHEMAS, TABLES, type RowOf, type Table } from "@/lib/money/types";

/**
 * Keeps two devices alike. Each works on its own copy and exchanges changes when there is a connection. The newer change of a row wins.
 * Balances need no rule, because they are counted from the entries and never written down.
 */
export type Row = Record<string, unknown> & { id: string; updated_at: string; deleted_at: string | null; changed_at: string };

/** The few things the sync asks of the server. Tests answer them with a PostgreSQL of their own. */
export interface Remote {
  hasProfile(): Promise<boolean>;
  makeProfile(): Promise<void>;
  /** In the order of `changed_at`, at most `PAGE` rows, from this moment on. */
  since(table: Table, from: string | null, skip: number): Promise<Row[]>;
  save(table: Table, rows: readonly Record<string, unknown>[]): Promise<void>;
  forget(table: Table, id: string, at: string): Promise<void>;
}
/** A row the server will never take. Trying it again doesn't help. */
export class Rejected extends Error {}
/** The books were removed from the account on another device. */
export class Wiped extends Error {}

export const PAGE = 500;
/** Two devices may write at the same moment, and the later one may be done first. Reading a little of the past again catches it. */
const OVERLAP = 15_000;
const SERVER_ONLY = new Set(["owner_id", "deleted_at", "changed_at"]);

const iso = (value: unknown): string | null => {
  const time = typeof value === "string" ? Date.parse(value) : Number.NaN;
  return Number.isNaN(time) ? null : new Date(time).toISOString();
};
/** From the server into the app. Everything is checked like something a person typed, and times get one spelling, because they are compared as text. */
export function incoming(table: Table, row: Row): db.Incoming | null {
  const at = iso(row.updated_at);
  if (!at) return null;
  if (row.deleted_at !== null) return { table, id: row.id, at, row: null };
  const own = Object.fromEntries(Object.entries(row).filter(([key]) => !SERVER_ONLY.has(key)));
  const read = SCHEMAS[table].safeParse({ ...own, created_at: iso(row.created_at), updated_at: at });
  return read.success ? { table, id: row.id, at, row: read.data as RowOf<Table> } : null;
}
/** From the app to the server. */
export const outgoing = (row: RowOf<Table>, at: string): Record<string, unknown> => ({ ...row, updated_at: at, deleted_at: null });

type Cursors = Partial<Record<Table, string>>;
const CURSORS = "sync_cursors";
export const readCursors = async (): Promise<Cursors> => JSON.parse((await db.readSetting(CURSORS)) ?? "{}") as Cursors;
export type Outcome = { received: number; sent: number; rejected: number };

/** One round: first everything new from the others, then everything new from here. */
export async function syncOnce(remote: Remote): Promise<Outcome> {
  const cursors = await readCursors();
  const met = Object.keys(cursors).length > 0;
  if (!(await remote.hasProfile())) {
    if (met) throw new Wiped("The books are gone from the account.");
    await remote.makeProfile();
  }

  let received = 0;
  for (const table of TABLES) {
    const last = cursors[table];
    const from = last ? new Date(Date.parse(last) - OVERLAP).toISOString() : null;
    let newest = last ?? new Date(0).toISOString();
    for (let skip = 0; ; skip += PAGE) {
      const rows = await remote.since(table, from, skip);
      received += await db.merge(rows.map((row) => incoming(table, row)).filter((entry) => entry !== null));
      for (const row of rows) if (Date.parse(row.changed_at) > Date.parse(newest)) newest = row.changed_at;
      if (rows.length < PAGE) break;
    }
    cursors[table] = newest;
    await db.writeSetting(CURSORS, JSON.stringify(cursors));
  }

  let sent = 0;
  let rejected = 0;
  const waiting = await db.pendingChanges();
  const books = await db.readBooks("own");
  // Wallets go first, because everything else points at them, and they are forgotten last for the same reason.
  for (const table of TABLES) {
    const local = new Map<string, RowOf<Table>>(books[table].map((row) => [row.id, row]));
    const rows = waiting.flatMap((change) => {
      const row = change.table === table && !change.gone ? local.get(change.id) : undefined;
      return row ? [{ change, row: outgoing(row, change.at) }] : [];
    });
    for (let at = 0; at < rows.length; at += 100) {
      const batch = rows.slice(at, at + 100);
      try {
        await remote.save(table, batch.map((entry) => entry.row));
        await db.settle(batch.map((entry) => entry.change));
        sent += batch.length;
      } catch (problem) {
        if (!(problem instanceof Rejected)) throw problem;
        // One bad row must not hold up the others.
        for (const entry of batch) {
          try {
            await remote.save(table, [entry.row]);
            await db.settle([entry.change]);
            sent += 1;
          } catch (single) {
            if (!(single instanceof Rejected)) throw single;
            rejected += 1;
          }
        }
      }
    }
  }
  for (const table of TABLES.toReversed()) for (const change of waiting) {
    if (change.table !== table || !change.gone) continue;
    await remote.forget(table, change.id, change.at);
    await db.settle([change]);
    sent += 1;
  }
  return { received, sent, rejected };
}

/** Starts over with an account: the next round sends everything that is on this device. */
export async function startOver(): Promise<void> {
  await db.writeSetting(CURSORS, null);
  await db.markAll();
}
