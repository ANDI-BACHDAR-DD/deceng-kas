import type { ReceiptReading } from "./shape";

/** Three invented receipts, and what stands on them for when there is no network. scripts/samples/receipts.html is where the pictures come from. */
export const SAMPLES: readonly { id: string; name: string; image: string; reading: ReceiptReading }[] = [
  {
    id: "minimarket", name: "Struk Minimarket", image: "/samples/minimarket.webp",
    reading: {
      is_receipt: true, merchant: "Minimarket Contoh", day: "2026-12-30", total: 87_400, direction: "OUT", category: "SHOPPING", payment: "Tunai", adjustments: -4_500,
      items: [{ name: "Beras 2,5 kg", quantity: 1, amount: 38_500 }, { name: "Telur 10 butir", quantity: 1, amount: 27_900 }, { name: "Sabun mandi cair", quantity: 1, amount: 16_000 }, { name: "Mi goreng paket 3", quantity: 1, amount: 9_500 }],
    },
  },
  {
    id: "qris", name: "Bukti Transfer QRIS Kafe", image: "/samples/qris.webp",
    reading: { is_receipt: true, merchant: "Kafe Contoh Kaliurang", day: "2026-12-29", total: 46_000, direction: "OUT", category: "FOOD", payment: "GoPay", items: [], adjustments: 0 },
  },
  {
    id: "listrik", name: "Tagihan Listrik PLN", image: "/samples/listrik.webp",
    reading: { is_receipt: true, merchant: "PLN Pascabayar", day: "2026-12-20", total: 277_500, direction: "OUT", category: "BILLS", payment: "BCA", items: [{ name: "Tagihan listrik Desember 2026", quantity: 1, amount: 275_000 }], adjustments: 2_500 },
  },
];
