import type { Metadata } from "next";
import { ScannerLoader } from "@/components/loaders";

export const metadata: Metadata = { title: "Pindai struk", description: "Foto struk, bukti QRIS, atau tangkapan layar m-banking, lalu catat dengan sekali tekan." };

export default function Page() {
  return <ScannerLoader />;
}
