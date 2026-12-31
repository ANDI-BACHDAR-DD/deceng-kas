"use client";

import { create } from "zustand";
import * as db from "@/lib/db";
import { paymentId } from "@/lib/money/bills";
import { dayOf } from "@/lib/money/days";
import { demoBooks } from "@/lib/money/demo";
import { freshBooks } from "@/lib/money/start";
import { EMPTY, TABLES, type Bill, type Books, type RowOf, type Source, type Table, type Transaction } from "@/lib/money/types";

const SPACE_KEY = "deceng-kas-space";
const WALLET_KEY = "deceng-kas-wallet";
export function recall(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
export function remember(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Private windows may refuse. The choice then lasts until the page closes.
  }
}

/** The sync listens here. It is not imported, because it has to read this store itself. */
let onChange: (() => void) | null = null;
export const whenBooksChange = (listener: () => void): void => {
  onChange = listener;
};
/** Writes on their way to the disk. Whoever reads the books anew waits for them, or it would bring back what was just changed. */
const writing = new Set<Promise<void>>();
const channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("deceng-kas");

export type Notice = { id: number; text: string; tone: "good" | "bad"; undo?: () => void };
/** What a form or the reader hands over. The store adds the rest. */
export type Draft = Pick<Transaction, "kind" | "amount" | "wallet_id" | "to_wallet_id" | "category" | "note" | "day"> & Partial<Pick<Transaction, "bill_id" | "bill_due" | "goal_id">>;

type KasState = {
  books: Books;
  phase: "loading" | "ready";
  space: db.Space;
  /** The day on which the books were read. */
  loadedOn: string | null;
  /** False when the browser refuses to store anything. The sample then lives in memory only. */
  stored: boolean;
  /** The wallet of the last typed entry, which is the best guess for the next one. */
  lastWallet: string | null;
  notice: Notice | null;
  load: (space?: db.Space) => Promise<void>;
  resetDemo: () => Promise<void>;
  /** One press from the sample to one's own books. */
  begin: () => Promise<void>;
  /** Takes the place of one's own books, for a restored backup or for starting over. */
  replace: (books: Books | null, text: string) => Promise<boolean>;
  edit: (edits: readonly db.Edit[], text?: string) => Promise<boolean>;
  add: (drafts: readonly Draft[], source: Source, text?: string) => Promise<boolean>;
  pay: (bill: Bill, due: string, wallet_id: string, amount: number) => Promise<boolean>;
  removeTransaction: (row: Transaction) => Promise<void>;
  say: (text: string, tone?: Notice["tone"], undo?: () => void) => void;
  dismiss: () => void;
};

const change = <T extends Table>(rows: Books[T], edit: db.Edit): Books[T] => {
  const list = rows as RowOf<T>[];
  if (!("put" in edit)) return list.filter((row) => row.id !== edit.drop) as Books[T];
  const row = edit.put as RowOf<T>;
  return (list.some((old) => old.id === row.id) ? list.map((old) => (old.id === row.id ? row : old)) : [...list, row]) as Books[T];
};
export function applied(books: Books, edits: readonly db.Edit[]): Books {
  const next: Books = { ...books };
  for (const edit of edits) (next as Record<Table, unknown>)[edit.table] = change(next[edit.table], edit);
  next.wallets = [...next.wallets].sort((a, b) => a.sort - b.sort || a.created_at.localeCompare(b.created_at));
  return next;
}
/** The way back from an edit: what was there before, row by row. */
const reverse = (books: Books, edits: readonly db.Edit[]): db.Edit[] =>
  edits.map((edit) => {
    const id = "put" in edit ? edit.put.id : edit.drop;
    const before = (books[edit.table] as { id: string }[]).find((row) => row.id === id);
    return (before ? { table: edit.table, put: before } : { table: edit.table, drop: id }) as db.Edit;
  });
const again = (edits: readonly db.Edit[]): db.Edit[] => edits.map((edit) => ("put" in edit ? ({ table: edit.table, put: { ...edit.put, updated_at: new Date().toISOString() } } as db.Edit) : edit));

export const useKas = create<KasState>((set, get) => {
  /** Shows a change at once, then stores it. If storing fails, the screen goes back, because an entry that only looks recorded is worse than none. */
  async function commit(books: Books, store: (space: db.Space) => Promise<void>): Promise<boolean> {
    const { books: before, stored, space } = get();
    set({ books });
    if (!stored) return true;
    const work = store(space);
    writing.add(work);
    try {
      await work;
      channel?.postMessage(space);
      if (space === "own") onChange?.();
      return true;
    } catch {
      set({ books: before });
      get().say("Perubahan tidak tersimpan. Periksa ruang kosong di perangkat, lalu coba lagi.", "bad");
      return false;
    } finally {
      writing.delete(work);
    }
  }

  return {
    books: EMPTY,
    phase: "loading",
    space: "demo",
    loadedOn: null,
    stored: true,
    lastWallet: null,
    notice: null,

    async load(wanted) {
      const space = wanted ?? (recall(SPACE_KEY) === "own" ? "own" : "demo");
      const now = new Date();
      const today = dayOf(now);
      let books: Books;
      let stored = true;
      try {
        if (space === "demo" && (await db.seededOn("demo")) !== today) await db.writeBooks("demo", demoBooks(now, today), today);
        do {
          await Promise.allSettled(writing);
          books = await db.readBooks(space);
        } while (writing.size > 0);
        if (space === "own" && books.wallets.length === 0) {
          books = freshBooks(now, () => crypto.randomUUID());
          await db.writeBooks("own", books, null);
        }
      } catch {
        stored = false;
        books = space === "demo" ? demoBooks(now, today) : freshBooks(now, () => crypto.randomUUID());
      }
      if (wanted) remember(SPACE_KEY, space);
      set({ books, space, stored, loadedOn: today, phase: "ready", lastWallet: recall(`${WALLET_KEY}-${space}`) });
      // Asks the browser not to clear real books when the disk fills up.
      if (space === "own") void navigator.storage?.persist?.().catch(() => false);
    },
    async resetDemo() {
      const now = new Date();
      const books = demoBooks(now, dayOf(now));
      if (await commit(books, () => db.writeBooks("demo", books, dayOf(now)))) get().say("Data contoh kembali seperti semula.");
    },
    async begin() {
      await get().load("own");
    },
    async replace(books, text) {
      const next = books ?? freshBooks(new Date(), () => crypto.randomUUID());
      const sorted = { ...next, wallets: [...next.wallets].sort((a, b) => a.sort - b.sort) };
      if (get().space !== "own") await get().load("own");
      const done = await commit(sorted, () => db.writeBooks("own", sorted, null));
      if (done) get().say(text);
      return done;
    },
    async edit(edits, text) {
      const back = reverse(get().books, edits);
      const done = await commit(applied(get().books, edits), (space) => db.apply(space, edits));
      if (done && text) get().say(text, "good", () => void get().edit(again(back)).then((undone) => undone && get().say("Sudah dibatalkan.")));
      return done;
    },
    async add(drafts, source, text) {
      const now = Date.now();
      const edits = drafts.map((draft, at): db.Edit => {
        // A millisecond apart, so that the entries of one sentence keep their order.
        const stamp = new Date(now + at).toISOString();
        return { table: "transactions", put: { bill_id: null, bill_due: null, goal_id: null, ...draft, id: draft.bill_id && draft.bill_due ? paymentId({ id: draft.bill_id }, draft.bill_due) : crypto.randomUUID(), source, created_at: stamp, updated_at: stamp } };
      });
      const done = await get().edit(edits, text ?? (drafts.length === 1 ? "Transaksi tercatat." : `${drafts.length} transaksi tercatat.`));
      const last = drafts.findLast((draft) => draft.kind === "EXPENSE");
      if (done && last) {
        set({ lastWallet: last.wallet_id });
        remember(`${WALLET_KEY}-${get().space}`, last.wallet_id);
      }
      return done;
    },
    async pay(bill, due, wallet_id, amount) {
      const now = new Date();
      const row: Transaction = { id: paymentId(bill, due), kind: "EXPENSE", amount, wallet_id, to_wallet_id: null, category: bill.category, note: bill.name, day: dayOf(now), source: "BILL", bill_id: bill.id, bill_due: due, goal_id: null, created_at: now.toISOString(), updated_at: now.toISOString() };
      return get().edit([{ table: "transactions", put: row }], `${bill.name} dicatat sudah dibayar.`);
    },
    async removeTransaction(row) {
      await get().edit([{ table: "transactions", drop: row.id }], "Transaksi dihapus.");
    },
    say(text, tone = "good", undo) {
      set({ notice: { id: Date.now() + Math.random(), text, tone, undo } });
    },
    dismiss() {
      set({ notice: null });
    },
  };
});

/** Another tab changed something. */
export function listenToOtherTabs(): () => void {
  const listen = (event: MessageEvent<db.Space>) => {
    if (event.data === useKas.getState().space) void useKas.getState().load();
  };
  channel?.addEventListener("message", listen);
  return () => channel?.removeEventListener("message", listen);
}
/** How much is in the books, for the page that deletes them. */
export const countOf = (books: Books): number => TABLES.reduce((sum, table) => sum + (table === "plan" ? 0 : books[table].length), 0);
