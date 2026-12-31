"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Table } from "@/lib/money/types";
import { PAGE, Rejected, type Remote, type Row } from "@/lib/sync/engine";

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

export const cloudConfigured = URL_ !== "" && KEY !== "";
/** Set when somebody asked for a link to choose a new password. */
export const RESET_KEY = "deceng-kas-reset";
export const SESSION_KEY = "deceng-kas-auth";

type Cloud = SupabaseClient;
let client: Promise<Cloud> | null = null;
/** Loaded on demand: whoever has no account never downloads the client and never contacts the account server. */
export function cloud(): Promise<Cloud> {
  if (!cloudConfigured) return Promise.reject(new Error("Accounts are not connected on this site."));
  client ??= import("@supabase/supabase-js").then(({ createClient }) => createClient(URL_, KEY, { auth: { storageKey: SESSION_KEY, flowType: "pkce", detectSessionInUrl: false, persistSession: true, autoRefreshToken: true } }));
  return client;
}

/** Whether the project has Google switched on, so that no button leads to an error page. */
export async function googleEnabled(): Promise<boolean> {
  if (!cloudConfigured) return false;
  try {
    const settings = (await (await fetch(`${URL_}/auth/v1/settings`, { headers: { apikey: KEY } })).json()) as { external?: { google?: boolean } };
    return settings.external?.google === true;
  } catch {
    return false;
  }
}

export const VIEWS: Record<Table, string> = { wallets: "deceng_kas_wallets", transactions: "deceng_kas_transactions", budgets: "deceng_kas_budgets", bills: "deceng_kas_bills", goals: "deceng_kas_goals", plan: "deceng_kas_plan" };
const PROFILES = "deceng_kas_profiles";
type Answer = { error: { code?: string; message: string } | null };
/** Class 22 and 23 of PostgreSQL are about the row itself. Everything else, such as a lost connection, may work later. */
function check({ error }: Answer): void {
  if (!error) return;
  if (/^2[23]/.test(error.code ?? "")) throw new Rejected(error.message);
  throw new Error(error.message);
}

export async function remoteOf(userId: string, email: string | null): Promise<Remote> {
  const base = await cloud();
  return {
    async hasProfile() {
      const answer = await base.from(PROFILES).select("id").eq("id", userId).maybeSingle();
      check(answer);
      return answer.data !== null;
    },
    async makeProfile() {
      check(await base.from(PROFILES).insert({ id: userId, email }));
    },
    async since(table, from, skip) {
      const all = base.from(VIEWS[table]).select("*").eq("owner_id", userId);
      const answer = await (from ? all.gte("changed_at", from) : all).order("changed_at").order("id").range(skip, skip + PAGE - 1);
      check(answer);
      return (answer.data ?? []) as Row[];
    },
    async save(table, rows) {
      // The key holds the owner too, because "FOOD" is the name of an envelope in every household.
      check(await base.from(VIEWS[table]).upsert(rows.map((row) => ({ ...row, owner_id: userId })), { onConflict: "owner_id,id" }));
    },
    async forget(table, id, at) {
      check(await base.from(VIEWS[table]).update({ deleted_at: at, updated_at: at }).eq("owner_id", userId).eq("id", id));
    },
  };
}

/** Removes the books from the account, on the server only. The account itself also belongs to the other Deceng apps and stays. */
export async function eraseCloud(userId: string): Promise<void> {
  check(await (await cloud()).from(PROFILES).delete().eq("id", userId));
}
