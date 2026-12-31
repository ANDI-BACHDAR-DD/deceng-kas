import type { Metadata } from "next";
import { SubscriptionsLoader } from "@/components/loaders";

export const metadata: Metadata = { title: "Tagihan dan langganan", description: "Tagihan yang mendekat, dan biaya semua langganan dalam setahun." };

export default function Page() {
  return <SubscriptionsLoader />;
}
