import type { Metadata } from "next";
import { AccountLoader } from "@/components/loaders";

export const metadata: Metadata = { title: "Akun dan cadangan", description: "Cadangan di perangkat, dan sinkronisasi opsional antarperangkat." };

export default function Page() {
  return <AccountLoader />;
}
