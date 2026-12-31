import type { Metadata } from "next";
import { GoalsLoader } from "@/components/loaders";

export const metadata: Metadata = { title: "Target tabungan", description: "Target, laju menabung, dan perkiraan kapan tercapai." };

export default function Page() {
  return <GoalsLoader />;
}
