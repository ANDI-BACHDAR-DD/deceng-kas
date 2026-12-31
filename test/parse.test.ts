import { describe, expect, it } from "vitest";
import { parseAmount } from "@/lib/parse/amount";
import { parse, type Item, type Known } from "@/lib/parse/parse";

const wallets = [
  { id: "bca", name: "Bank BCA", kind: "BANK" }, { id: "gopay", name: "GoPay & QRIS", kind: "EWALLET" }, { id: "cash", name: "Tunai / Dompet", kind: "CASH" }, { id: "save", name: "Tabungan Studi S3 & Darurat", kind: "SAVINGS" },
] as const;
const known: Known = { wallets, today: "2026-12-31", fallback: "gopay" };
const read = (text: string, more: Partial<Known> = {}) => parse(text, { ...known, ...more });
/** Kind, amount, category, wallet and note in one line. */
const line = ({ kind, amount, category, wallet_id, to_wallet_id, note }: Item) => [kind[0], amount, category ?? "-", to_wallet_id ? `${wallet_id}>${to_wallet_id}` : wallet_id, note].join(" ");
const lines = (text: string, more?: Partial<Known>) => read(text, more).map(line);

describe("amounts", () => {
  it.each([
    ["28rb", 28_000], ["28 rb", 28_000], ["28ribu", 28_000], ["28k", 28_000], ["28K", 28_000], ["1,5jt", 1_500_000], ["1.5jt", 1_500_000], ["12jt", 12_000_000], ["12 juta", 12_000_000], ["1,25 juta", 1_250_000], ["0,5jt", 500_000],
    ["Rp 28.000", 28_000], ["Rp28.000,-", 28_000], ["rp. 28000", 28_000], ["1.250.000", 1_250_000], ["1,250,000", 1_250_000], ["1.250.000,00", 1_250_000], ["12.450.000", 12_450_000], ["28500", 28_500], ["7,5rb", 7_500], ["2.500", 2_500], ["12,75jt", 12_750_000], ["1,15jt", 1_150_000], ["2,29jt", 2_290_000],
    ["1jt 250rb", 1_250_000], ["1 juta 250 ribu", 1_250_000], ["1jt500rb", 1_500_000], ["2 ratus ribu", 200_000], ["250 perak", 250], ["5 ribu rupiah", 5_000], ["1.250rb", 1_250], ["1 miliar", 1_000_000_000],
    ["dua puluh delapan ribu", 28_000], ["seratus lima puluh ribu", 150_000], ["dua belas juta", 12_000_000], ["satu juta dua ratus lima puluh ribu", 1_250_000], ["setengah juta", 500_000], ["seribu", 1_000], ["sejuta", 1_000_000], ["tiga ratus tujuh puluh lima ribu", 375_000], ["dua koma lima juta", 2_500_000], ["sebelas ribu", 11_000], ["lima belas ribu", 15_000], ["seratus ribu", 100_000], ["seribu lima ratus", 1_500], ["dua ribu lima ratus", 2_500],
    ["twenty five thousand", 25_000], ["two hundred thousand", 200_000], ["one million", 1_000_000], ["goceng", 5_000], ["ceban", 10_000], ["gocap", 50_000], ["cepek", 100_000],
  ])("%s is %i", (text, value) => expect(parseAmount(text)).toBe(value));
  it.each(["", "kopi", "28rb kopi", "abc123", "-", "1.2.3"])("%j is no amount", (text) => expect(parseAmount(text)).toBeNull());
});

describe("a sentence with several entries", () => {
  it("reads the example of the product brief", () => {
    expect(lines("Gajian masuk 12jt ke BCA, bayar listrik 450rb, beli kopi 28rb pakai QRIS GoPay, isi pertamax 50rb")).toEqual(["I 12000000 SALARY bca Gajian", "E 450000 BILLS gopay Listrik", "E 28000 FOOD gopay Kopi", "E 50000 TRANSPORT gopay Pertamax"]);
    expect(lines("Gajian masuk 12jt ke BCA, kopi 28rb qris gopay, bensin pertamax 50rb, bayar internet 350rb")).toEqual(["I 12000000 SALARY bca Gajian", "E 28000 FOOD gopay Kopi", "E 50000 TRANSPORT gopay Bensin pertamax", "E 350000 BILLS gopay Internet"]);
    expect(lines("gaji 15jt bca, makan siang 45rb, parkir 5rb tunai")).toEqual(["I 15000000 SALARY bca Gaji", "E 45000 FOOD gopay Makan siang", "E 5000 TRANSPORT cash Parkir"]);
  });
  it("needs no commas, because speech has none", () => {
    expect(lines("kopi 28 ribu bensin 50 ribu parkir 5 ribu")).toEqual(["E 28000 FOOD gopay Kopi", "E 50000 TRANSPORT gopay Bensin", "E 5000 TRANSPORT gopay Parkir"]);
    expect(lines("kopi dua puluh delapan ribu pakai tunai bensin lima puluh ribu dari bca")).toEqual(["E 28000 FOOD cash Kopi", "E 50000 TRANSPORT bca Bensin"]);
    expect(lines("beli kopi 28rb terus isi bensin 50rb dan bayar parkir 5rb")).toEqual(["E 28000 FOOD gopay Kopi", "E 50000 TRANSPORT gopay Bensin", "E 5000 TRANSPORT gopay Parkir"]);
  });
  it("understands English", () => {
    expect(lines("coffee 28k with gopay, lunch 45k cash, received salary 15 million to bca")).toEqual(["E 28000 FOOD gopay Coffee", "E 45000 FOOD cash Lunch", "I 15000000 SALARY bca Salary"]);
    expect(lines("28k coffee, 50k gas station, 12k parking")).toEqual(["E 28000 FOOD gopay Coffee", "E 50000 TRANSPORT gopay Gas station", "E 12000 TRANSPORT gopay Parking"]);
  });
  it("reads the amount first as well", () => {
    expect(lines("28rb kopi 50rb bensin")).toEqual(["E 28000 FOOD gopay Kopi", "E 50000 TRANSPORT gopay Bensin"]);
    expect(lines("28rb kopi")).toEqual(["E 28000 FOOD gopay Kopi"]);
  });
  it("keeps a list with one price together", () => {
    expect(lines("sabun, sampo, odol 45rb")).toEqual(["E 45000 SHOPPING gopay Sabun, sampo, odol"]);
    expect(lines("sabun dan sampo 45rb tunai")).toEqual(["E 45000 SHOPPING cash Sabun dan sampo"]);
  });
  it("gives a wallet after the comma to what came before, and “semua” to everything", () => {
    expect(lines("kopi 28rb, tunai")).toEqual(["E 28000 FOOD cash Kopi"]);
    expect(lines("kopi 28rb, bensin 50rb, semuanya pakai bca")).toEqual(["E 28000 FOOD bca Kopi", "E 50000 TRANSPORT bca Bensin"]);
  });
  it("works line by line", () => expect(lines("kopi 28rb\nbensin 50rb\n\nparkir 2rb")).toHaveLength(3));
});

describe("numbers that are no money", () => {
  it.each([
    ["pertamax 3 liter 50rb", "E 50000 TRANSPORT gopay Pertamax 3 liter"], ["2 kopi 56rb", "E 56000 FOOD gopay 2 kopi"], ["indomie 5 bungkus 17.500", "E 17500 FOOD gopay Indomie 5 bungkus"], ["paket data 20 gb 100rb", "E 100000 BILLS gopay Paket data 20 gb"],
    ["2x28rb kopi", "E 56000 FOOD gopay Kopi"], ["kopi 2 x 28rb", "E 56000 FOOD gopay Kopi"], ["kopi 3 @ 15rb tunai", "E 45000 FOOD cash Kopi"], ["lari 10 km daftar lomba 250rb", "E 250000 HOBBY gopay Lari 10 km daftar lomba"],
  ])("%s", (text, expected) => expect(lines(text)).toEqual([expected]));
  it("asks about a bare number instead of deciding", () => {
    const [item] = read("kopi 28");
    expect(item).toMatchObject({ amount: 28_000, doubts: ["AMOUNT", "WALLET"] });
    expect(read("kopi 28rb")[0]!.doubts).toEqual(["WALLET"]);
    expect(read("kopi 28rb gopay")[0]!.doubts).toEqual([]);
  });
  it("finds nothing where nothing was spent", () => {
    for (const text of ["", "halo", "beli kopi", "jam 7 lari 5 km", ",,,", "🙂"]) expect(read(text)).toEqual([]);
  });
});

describe("in, out, or only from one pocket to another", () => {
  it.each([
    ["bayar gaji mbak 1,5jt", "E 1500000"], ["tiket masuk candi 50rb", "E 50000"], ["bonus proyek 2jt masuk bca", "I 2000000"], ["jual sepeda 1,2jt tunai", "I 1200000"], ["refund tokopedia 150rb", "I 150000"], ["cashback 5rb", "I 5000"], ["beasiswa 3jt ke bca", "I 3000000"], ["dapat kiriman dari ibu 500rb", "I 500000"], ["beli kado ulang tahun 200rb", "E 200000"], ["transfer 500rb ke ibu", "E 500000"], ["honor ngajar 750rb", "I 750000"], ["got paid 3 million freelance to bca", "I 3000000"], ["paid rent 1.5 million", "E 1500000"],
  ])("%s", (text, expected) => expect(lines(text)[0]).toMatch(new RegExp(`^${expected} `)));
  it.each([
    ["transfer 500rb dari bca ke gopay", "T 500000 - bca>gopay Transfer antardompet"], ["topup gopay 200rb dari bca", "T 200000 - bca>gopay Transfer antardompet"], ["top up gopay 200rb pakai bca", "T 200000 - bca>gopay Transfer antardompet"], ["tarik tunai 300rb dari bca", "T 300000 - bca>cash Tarik tunai"], ["nabung 1jt dari bca", "T 1000000 - bca>save Menabung"], ["pindahin 250rb dari gopay ke bca", "T 250000 - gopay>bca Transfer antardompet"], ["isi gopay 100rb dari bca", "T 100000 - bca>gopay Transfer antardompet"], ["setor tunai 400rb ke bca dari tunai", "T 400000 - cash>bca Transfer antardompet"],
  ])("%s", (text, expected) => expect(lines(text)).toEqual([expected]));
  it("never lets a transfer start and end in the same wallet", () => {
    const [item] = read("topup gopay 200rb");
    expect(item).toMatchObject({ kind: "TRANSFER", to_wallet_id: "gopay", wallet_id: "bca", doubts: ["WALLET"] });
  });
  it("keeps “isi” and “transfer” as expenses when no own wallet is meant", () => {
    expect(lines("isi pulsa 50rb")).toEqual(["E 50000 BILLS gopay Pulsa"]);
    expect(lines("isi pertamax 50rb pakai bca")).toEqual(["E 50000 TRANSPORT bca Pertamax"]);
  });
});

describe("wallets", () => {
  it("says so when a wallet is named that doesn't exist", () => expect(read("kopi 28rb pakai ovo")[0]).toMatchObject({ unknown: "ovo", wallet_id: "gopay", doubts: ["WALLET_UNKNOWN"] }));
  it("doesn't take common words for banks", () => {
    expect(read("sumbangan dana sosial 50rb")[0]).toMatchObject({ unknown: null, category: "FAMILY" });
    expect(read("kopi 28rb pakai dana")[0]).toMatchObject({ unknown: "dana" });
  });
  it("keeps a top-up of somebody else's wallet as an expense that says where it went", () => expect(read("top up ovo 100rb dari bca")[0]).toMatchObject({ kind: "EXPENSE", wallet_id: "bca", note: "Top up OVO", unknown: "ovo" }));
  it("sends a salary to the bank when none is named", () => expect(read("gajian 8jt")[0]).toMatchObject({ kind: "INCOME", wallet_id: "bca", doubts: ["WALLET"] }));
  it("tells two wallets of one bank apart by their full names", () => {
    const two = [{ id: "a", name: "BCA Gaji", kind: "BANK" }, { id: "b", name: "BCA Usaha", kind: "BANK" }] as const;
    expect(read("kopi 28rb bca usaha", { wallets: two, fallback: "a" })[0]!.wallet_id).toBe("b");
  });
});

describe("days", () => {
  const day = (text: string) => read(text).map((item) => item.day);
  it.each([
    ["kopi kemarin 28rb", "2026-12-30"], ["kopi kemarin lusa 28rb", "2026-12-29"], ["tadi pagi kopi 28rb", "2026-12-31"], ["tadi malam makan 28rb", "2026-12-30"], ["kopi 3 hari lalu 28rb", "2026-12-28"], ["kopi tanggal 12 28rb", "2026-12-12"], ["kopi 12 november 28rb", "2026-11-12"], ["kopi 5/12 28rb", "2026-12-05"], ["yesterday coffee 28k", "2026-12-30"], ["hari senin makan 30rb", "2026-12-28"], ["senin lalu makan 30rb", "2026-12-28"], ["hari kamis lalu makan 30rb", "2026-12-24"], ["sedekah jumat 20rb", "2026-12-31"], ["senin makan 30rb", "2026-12-28"], ["2 minggu laundry 40rb", "2026-12-31"],
  ])("%s", (text, expected) => expect(day(text)).toEqual([expected]));
  it("lets a day at the beginning count for all that follows, and one inside only for its item", () => {
    expect(day("kemarin: makan 30rb, bensin 50rb")).toEqual(["2026-12-30", "2026-12-30"]);
    expect(day("makan 30rb kemarin, bensin 50rb")).toEqual(["2026-12-30", "2026-12-31"]);
  });
  it("leaves the day out of the note", () => expect(read("kopi kemarin 28rb")[0]!.note).toBe("Kopi"));
  it("writes short names in capitals", () => expect(read("12 des bayar bpjs 150rb")[0]).toMatchObject({ note: "BPJS", day: "2026-12-12" }));
  it("never looks into the future", () => expect(read("kopi tanggal 15 28rb", { today: "2026-12-10" })[0]!.day).toBe("2026-11-15"));
});

describe("what somebody corrected before", () => {
  it("is read the same way the next time", () => {
    const past = [{ kind: "EXPENSE", note: "Mbak Sri", category: "FAMILY" }, { kind: "INCOME", note: "Kos lantai 2", category: "BUSINESS" }] as const;
    expect(read("mbak sri 200rb", { past })[0]!.category).toBe("FAMILY");
    expect(read("kos lantai 2 800rb", { past })[0]).toMatchObject({ kind: "INCOME", category: "BUSINESS" });
    expect(read("bayar kos lantai 2 800rb", { past })[0]!.kind).toBe("EXPENSE");
  });
});

it("survives anything that can be typed", () => {
  const alphabet = ["kopi", "28", "rb", "jt", ",", ".", "Rp", "dan", "ke", "dari", "bca", "x", "@", "kemarin", "tanggal", "1.250", "-", "\n", "transfer", "topup", "gopay", "semua", "seratus", "puluh", "koma", "🙂", "/", "12", "minggu", "hari"];
  let seed = 7;
  const next = () => (seed = (seed * 48271) % 2147483647);
  for (let round = 0; round < 4000; round += 1) {
    const text = Array.from({ length: 1 + (next() % 12) }, () => alphabet[next() % alphabet.length]).join(next() % 3 ? " " : "");
    for (const item of read(text)) {
      expect(Number.isInteger(item.amount) && item.amount > 0, text).toBe(true);
      expect(item.day <= known.today, text).toBe(true);
      if (item.kind === "TRANSFER") expect(item.to_wallet_id !== null && item.to_wallet_id !== item.wallet_id, text).toBe(true);
    }
  }
});
