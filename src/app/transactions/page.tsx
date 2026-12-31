import type { Metadata } from "next";
import { HistoryLoader } from "@/components/loaders";

export const metadata: Metadata = { title: "Riwayat", description: "Semua transaksi, per bulan atau lewat pencarian." };

export default function Page() {
  return <HistoryLoader />;
}
