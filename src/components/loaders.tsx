"use client";

import dynamic from "next/dynamic";
import { Outline } from "@/components/ui/outline";

/** Every page reads IndexedDB and the clock of the device, so the server draws only an outline of it. */
export const DashboardLoader = dynamic(() => import("./home/dashboard").then((module) => module.Dashboard), { ssr: false, loading: () => <Outline title="Jatah aman hari ini" /> });
export const ScannerLoader = dynamic(() => import("./scan/scanner").then((module) => module.Scanner), { ssr: false, loading: () => <Outline title="Pindai struk" /> });
export const BudgetsLoader = dynamic(() => import("./budgets/budgets").then((module) => module.Budgets), { ssr: false, loading: () => <Outline title="Anggaran" /> });
export const HistoryLoader = dynamic(() => import("./transactions/history").then((module) => module.History), { ssr: false, loading: () => <Outline title="Riwayat" /> });
export const SubscriptionsLoader = dynamic(() => import("./bills/subscriptions").then((module) => module.Subscriptions), { ssr: false, loading: () => <Outline title="Tagihan dan langganan" /> });
export const GoalsLoader = dynamic(() => import("./goals/goals").then((module) => module.Goals), { ssr: false, loading: () => <Outline title="Target tabungan" /> });
export const AnalyticsLoader = dynamic(() => import("./analytics/analytics").then((module) => module.Analytics), { ssr: false, loading: () => <Outline title="Analitik" /> });
export const AccountLoader = dynamic(() => import("./account/account-view").then((module) => module.AccountView), { ssr: false, loading: () => <Outline title="Akun dan cadangan" /> });
export const CallbackLoader = dynamic(() => import("./account/callback").then((module) => module.Callback), { ssr: false });
