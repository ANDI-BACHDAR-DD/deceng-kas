"use client";

import { create } from "zustand";
import * as db from "@/lib/db";
import { cloud, cloudConfigured, eraseCloud, remoteOf, SESSION_KEY } from "@/lib/supabase";
import { startOver, syncOnce, Wiped } from "@/lib/sync/engine";
import { untouched } from "@/lib/money/start";
import { useKas, whenBooksChange } from "./kas";

/** The account whose books are on this device. */
const OWNER = "sync_owner";
const LAST = "sync_last";

type SyncState = {
  account: "loading" | "guest" | "signed-in";
  userId: string | null;
  email: string | null;
  /** Off until somebody switches it on, also for whoever is signed in: somebody's money is told to a server only after a clear yes. */
  on: boolean;
  /** This device holds the books of a different account. */
  foreign: boolean;
  state: "IDLE" | "RUNNING" | "WAITING" | "TROUBLE" | "WIPED";
  last: string | null;
  rejected: number;
  boot: () => Promise<void>;
  refresh: () => Promise<void>;
  turnOn: (how: "TOGETHER" | "REPLACE") => Promise<void>;
  turnOff: () => Promise<void>;
  /** Removes the books from the server. This device keeps its copy. */
  erase: () => Promise<boolean>;
  signOut: (clear: boolean) => Promise<void>;
  run: () => Promise<void>;
  soon: () => void;
};

const NOBODY = { account: "guest", userId: null, email: null, on: false, foreign: false, state: "IDLE", last: null, rejected: 0 } as const;
let timer: ReturnType<typeof setTimeout> | null = null;
let current: Promise<void> | null = null;

/** One round at a time, also across open tabs. */
const alone = (work: () => Promise<void>): Promise<void> => (typeof navigator !== "undefined" && navigator.locks ? navigator.locks.request("deceng-kas-sync", async () => work()).then(() => undefined) : work());

export const useSync = create<SyncState>((set, get) => ({
  ...NOBODY,
  account: "loading",

  async boot() {
    if (get().account !== "loading") return;
    let kept: string | null = null;
    try {
      kept = cloudConfigured ? localStorage.getItem(SESSION_KEY) : null;
    } catch {
      // No storage, no session.
    }
    if (kept) await get().refresh();
    else set(NOBODY);
  },
  async refresh() {
    try {
      const { data } = await (await cloud()).auth.getSession();
      const user = data.session?.user;
      if (!user) return set(NOBODY);
      const [owner, last] = await Promise.all([db.readSetting(OWNER), db.readSetting(LAST)]);
      set({ account: "signed-in", userId: user.id, email: user.email ?? null, on: owner === user.id, foreign: owner !== null && owner !== user.id, last });
      if (owner === user.id) void get().run();
    } catch {
      set(NOBODY);
    }
  },
  async turnOn(how) {
    const { userId } = get();
    if (!userId) return;
    // Books that nobody has touched yet have nothing to add to an account, only three empty wallets.
    if (how === "REPLACE" || untouched(await db.readBooks("own"))) await db.clearOwn();
    else await startOver();
    await db.writeSetting(OWNER, userId);
    set({ on: true, foreign: false, state: "IDLE" });
    await get().run();
    await useKas.getState().load("own");
  },
  async turnOff() {
    await db.writeSetting(OWNER, null);
    await db.writeSetting("sync_cursors", null);
    await db.writeSetting(LAST, null);
    set({ on: false, state: "IDLE", last: null, rejected: 0 });
  },
  async erase() {
    const { userId } = get();
    if (!userId) return false;
    try {
      await current;
      await eraseCloud(userId);
      await get().turnOff();
      return true;
    } catch {
      return false;
    }
  },
  async signOut(clear) {
    if (timer) clearTimeout(timer);
    await current;
    // Local scope signs out this device, and works without a connection.
    await (await cloud()).auth.signOut({ scope: "local" });
    set(NOBODY);
    if (!clear) return;
    await db.clearOwn();
    await useKas.getState().load("demo");
  },
  run() {
    if (current) return current;
    const work = alone(async () => {
      const { on, userId, email } = get();
      if (!on || !userId) return;
      if (!navigator.onLine) return set({ state: "WAITING" });
      set({ state: "RUNNING" });
      try {
        const { received, rejected } = await syncOnce(await remoteOf(userId, email));
        const last = new Date().toISOString();
        await db.writeSetting(LAST, last);
        set({ state: rejected > 0 ? "TROUBLE" : "IDLE", last, rejected });
        if (received > 0 && useKas.getState().space === "own") await useKas.getState().load();
      } catch (problem) {
        // Another device took the books out of the account. Nothing is sent again without a new yes.
        if (problem instanceof Wiped) {
          await get().turnOff();
          set({ state: "WIPED" });
        } else set({ state: navigator.onLine ? "TROUBLE" : "WAITING", rejected: 0 });
      }
    }).finally(() => {
      current = null;
    });
    current = work;
    return work;
  },
  soon() {
    if (!get().on) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      // A round that is under way may have read the list before this change.
      void (current ?? Promise.resolve()).then(() => get().run());
    }, 1200);
  },
}));
whenBooksChange(() => useSync.getState().soon());
