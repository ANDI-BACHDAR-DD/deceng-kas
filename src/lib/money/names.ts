import type { Category, ExpenseCategory, GOAL_ICONS, WalletColour, WalletKind } from "./types";

export const CATEGORY_NAMES: Record<Category, string> = {
  FOOD: "Makan & Ngopi", TRANSPORT: "Transportasi & Bensin", BILLS: "Tagihan & Internet", SHOPPING: "Belanja & Kebutuhan", HOBBY: "Hobi & Lari", RESEARCH: "Riset & Buku", HEALTH: "Kesehatan", FAMILY: "Keluarga & Sedekah", OTHER: "Lainnya",
  SALARY: "Gaji", BUSINESS: "Usaha & Freelance", GIFT: "Hadiah & Bonus", OTHER_INCOME: "Pemasukan lain",
};
/** For the narrow places of a phone. */
export const SHORT_NAMES: Record<ExpenseCategory, string> = { FOOD: "Makan", TRANSPORT: "Transportasi", BILLS: "Tagihan", SHOPPING: "Belanja", HOBBY: "Hobi", RESEARCH: "Riset", HEALTH: "Kesehatan", FAMILY: "Keluarga", OTHER: "Lainnya" };
export const WALLET_KIND_NAMES: Record<WalletKind, string> = { BANK: "Bank", EWALLET: "E-wallet", CASH: "Tunai", SAVINGS: "Tabungan" };
export const WALLET_COLOUR_NAMES: Record<WalletColour, string> = { indigo: "Nila", cyan: "Toska", mint: "Hijau", violet: "Ungu", amber: "Kuning", rose: "Merah", slate: "Abu-abu" };
export const GOAL_ICON_NAMES: Record<(typeof GOAL_ICONS)[number], string> = { shield: "Darurat", plane: "Perjalanan", mountain: "Gunung", laptop: "Laptop", home: "Rumah", car: "Kendaraan", heart: "Keluarga", star: "Lainnya" };
