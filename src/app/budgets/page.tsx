import type { Metadata } from "next";
import { BudgetsLoader } from "@/components/loaders";

export const metadata: Metadata = { title: "Anggaran", description: "Batas belanja per kategori, dari gajian ke gajian." };

export default function Page() {
  return <BudgetsLoader />;
}
