import type { Metadata } from "next";
import { AnalyticsLoader } from "@/components/loaders";

export const metadata: Metadata = { title: "Analitik", description: "Enam bulan terakhir, kategori terbesar, laju belanja, dan laporan Excel atau PDF." };

export default function Page() {
  return <AnalyticsLoader />;
}
