import { BellRing, ChartPie, House, ReceiptText, ScanLine, Target, WalletMinimal } from "lucide-react";

export const PAGES = [
  { href: "/", name: "Beranda", icon: House },
  { href: "/transactions", name: "Riwayat", icon: ReceiptText },
  { href: "/scan", name: "Pindai struk", icon: ScanLine },
  { href: "/budgets", name: "Anggaran", icon: WalletMinimal },
  { href: "/subscriptions", name: "Tagihan", icon: BellRing },
  { href: "/goals", name: "Target", icon: Target },
  { href: "/analytics", name: "Analitik", icon: ChartPie },
] as const;
