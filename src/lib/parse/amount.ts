import { MOST } from "@/lib/money/types";

/** One word of the sentence, with its place in the original text. */
export type Token = { text: string; start: number; end: number };

/** Splits into words, numbers and separators. "28rb" becomes "28" and "rb", "1,5jt" stays one number, and a comma after a word is a separator. */
export function tokenize(input: string): Token[] {
  const pattern = /\d+(?:[.,]\d+)*|\p{L}[\p{L}\p{M}]*(?:[-'’]\p{L}[\p{L}\p{M}]*)*|[^\s\p{L}\d]|\n/gu;
  return [...input.matchAll(pattern)].map((match) => ({ text: match[0].toLowerCase(), start: match.index, end: match.index + match[0].length }));
}

const UNITS: Record<string, number> = {
  rb: 1e3, ribu: 1e3, rebu: 1e3, rbu: 1e3, k: 1e3, thousand: 1e3, grand: 1e3, rban: 1e3, ribuan: 1e3,
  jt: 1e6, juta: 1e6, jta: 1e6, million: 1e6, mio: 1e6, mil: 1e6, jeti: 1e6, jutaan: 1e6,
  ratus: 1e2, puluh: 10, miliar: 1e9, milyar: 1e9, billion: 1e9,
};
/** Units that say by themselves that this is money. */
const MONEY = new Set(["rb", "ribu", "rebu", "rbu", "k", "thousand", "grand", "jt", "juta", "jta", "million", "mio", "mil", "jeti", "miliar", "milyar", "billion", "rban", "ribuan", "jutaan"]);

/** Amounts with a name of their own, from Hokkien, as they are said at a market stall. */
const SLANG: Record<string, number> = { gopek: 500, seceng: 1e3, goceng: 5e3, ceban: 1e4, goban: 5e4, gocap: 5e4, cepek: 1e5, gopekceng: 5e5, sejuta: 1e6, seribu: 1e3, serebu: 1e3, selawe: 25e3 };

const ONES: Record<string, number> = {
  satu: 1, dua: 2, tiga: 3, empat: 4, lima: 5, enam: 6, tujuh: 7, delapan: 8, lapan: 8, sembilan: 9, sepuluh: 10, sebelas: 11,
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
};
const TENS: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const WORDS = new Set([...Object.keys(ONES), ...Object.keys(TENS), "belas", "puluh", "ratus", "seratus", "ribu", "seribu", "rebu", "juta", "sejuta", "miliar", "hundred", "thousand", "million", "setengah", "koma"]);

/** "dua puluh delapan ribu", "seratus lima puluh ribu", "dua koma lima juta", "twenty five thousand". */
function fromWords(tokens: readonly Token[], from: number): { value: number; next: number; money: boolean } | null {
  let at = from;
  let total = 0;
  let group = 0;
  let last = 0;
  let money = false;
  let decimal = 0;
  for (; at < tokens.length; at += 1) {
    const word = tokens[at]!.text;
    if (word === "-" && at > from && WORDS.has(tokens[at + 1]?.text ?? "")) continue;
    if (!WORDS.has(word)) break;
    if (decimal > 0 && word in ONES) {
      group += ONES[word]! * decimal;
      decimal /= 10;
    } else if (word in ONES) {
      last = ONES[word]!;
      group += last;
    } else if (word in TENS) group += TENS[word]!;
    else if (word === "belas") group += 10;
    else if (word === "puluh") group += last * 9;
    else if (word === "ratus" || word === "hundred") group += last * 99;
    else if (word === "seratus") group += 100;
    else if (word === "setengah") group += 0.5;
    else if (word === "koma") decimal = 0.1;
    else if (word === "seribu" || word === "sejuta") {
      total += word === "seribu" ? 1e3 : 1e6;
      group = 0;
      money = true;
    } else {
      total += (group || 1) * UNITS[word]!;
      group = 0;
      decimal = 0;
      money = true;
    }
    if (word !== "koma" && !(word in ONES)) last = 0;
  }
  return at === from ? null : { value: Math.round(total + group), next: at, money };
}

/** "1.250.000" and "1,5" and "12.5": three digits after every mark mean thousands, unless a unit follows a single comma. */
function fromDigits(text: string, unit: boolean): { value: number; grouped: boolean } | null {
  const parts = text.split(/[.,]/);
  if (parts.length === 1) return { value: Number(text), grouped: false };
  const thousands = parts[0]!.length <= 3 && parts.slice(1).every((part) => part.length === 3);
  if (thousands && !(unit && parts.length === 2)) return { value: Number(parts.join("")), grouped: true };
  // 1.250.000,00 and 1,250,000.00 end in cents.
  const cents = parts.at(-1)!;
  if (parts.length > 2 && cents.length <= 2 && parts.slice(1, -1).every((part) => part.length === 3)) return { value: Number(parts.slice(0, -1).join("")), grouped: true };
  if (parts.length === 2) return { value: Number(`${parts[0]}.${parts[1]}`), grouped: false };
  return null;
}

export type Money = {
  /** The first word that belongs to the amount, and the first one after it. */
  from: number;
  next: number;
  value: number;
  /** False for a bare "28", which most likely means 28 thousand but doesn't say so. */
  sure: boolean;
  times: number;
};

const CURRENCY = new Set(["rp", "idr", "rupiah", "perak"]);
/** What a number counts, when it doesn't count money. */
const COUNTED = new Set(["x", "kali", "pcs", "pc", "buah", "biji", "bungkus", "botol", "gelas", "cup", "porsi", "liter", "l", "ltr", "kg", "kilo", "gram", "gr", "g", "ml", "km", "m", "meter", "orang", "org", "lembar", "kotak", "dus", "pack", "pak", "sachet", "kaleng", "tablet", "strip", "hari", "minggu", "bulan", "tahun", "bln", "thn", "jam", "menit", "malam", "am", "pm", "gb", "mb", "mbps", "watt", "kwh", "va", "persen", "ons", "ekor", "butir", "tusuk", "slice", "items", "item", "days", "day", "months", "month", "hours", "hour", "bottles", "cups", "inch", "tiket", "potong", "pasang", "set", "roll", "karung"]);
/** What a number names, when it stands behind one of these. */
const NAMED = new Set(["tanggal", "tgl", "jam", "pukul", "nomor", "no", "lantai", "blok", "gate", "terminal", "pertamina", "iphone", "season", "episode", "bab", "vol", "seri", "ke", "bagian", "part", "semester", "rt", "rw", "km", "usia", "umur", "date"]);

/** Reads one amount that begins at this word, or nothing. */
export function readAmount(tokens: readonly Token[], from: number): Money | null {
  let at = from;
  let currency = false;
  while (CURRENCY.has(tokens[at]?.text ?? "") || (currency && tokens[at]?.text === ".")) {
    at += 1;
    currency = true;
  }
  const first = tokens[at];
  if (!first) return null;
  const finish = (value: number, next: number, sure: boolean, times = 1): Money | null => {
    let end = next;
    if (CURRENCY.has(tokens[end]?.text ?? "")) {
      end += 1;
      sure = true;
    }
    // "Rp 28.000,-"
    if ((tokens[end]?.text === "," || tokens[end]?.text === ".") && tokens[end + 1]?.text === "-") end += 2;
    const whole = Math.round(value) * times;
    return whole >= 1 && whole <= MOST ? { from, next: end, value: whole, sure: sure || currency, times } : null;
  };

  if (/^\d/.test(first.text)) {
    const after = tokens[at + 1]?.text ?? "";
    // "2 x 28rb" and "2 @ 28rb"
    if (!currency && /^\d{1,3}$/.test(first.text) && (after === "x" || after === "×" || after === "@" || after === "*")) {
      const each = readAmount(tokens, at + 2);
      if (each?.sure) return finish(each.value, each.next, true, Number(first.text));
    }
    let next = at + 1;
    let factor = 1;
    let named = false;
    let extra = 0;
    // "1 juta 250 ribu", "2 ratus ribu", "1jt500rb"
    while (tokens[next] && tokens[next]!.text in UNITS && !(tokens[next]!.text === "k" && factor > 1)) {
      factor *= UNITS[tokens[next]!.text]!;
      named ||= MONEY.has(tokens[next]!.text);
      next += 1;
    }
    const number = fromDigits(first.text, named);
    if (!number) return null;
    if (named && factor >= 1e6) {
      const rest = readAmount(tokens, next);
      if (rest?.sure && rest.times === 1 && rest.value < 1e6 && /^\d/.test(tokens[next]!.text) && tokens.slice(next, rest.next).some((token) => MONEY.has(token.text))) {
        extra = rest.value;
        next = rest.next;
      }
    }
    // Rounding once here keeps 1,15 jt from becoming 1.149.999.
    const value = Math.round(number.value * factor) + extra;
    if (named) return finish(value, next, true);
    if (CURRENCY.has(after) || currency) return finish(value, next, true);
    if (COUNTED.has(after) || NAMED.has(tokens[from - 1]?.text ?? "")) return null;
    if (number.grouped || value >= 1000) return finish(value, next, true);
    return value >= 1 && Number.isInteger(number.value) ? finish(value, next, false) : null;
  }

  if (first.text in SLANG && !(WORDS.has(first.text) && WORDS.has(tokens[at + 1]?.text ?? ""))) return finish(SLANG[first.text]!, at + 1, true);
  if (WORDS.has(first.text)) {
    const words = fromWords(tokens, at);
    // "satu kopi" counts cups. Only words that end in a unit of money are money.
    if (words && (words.money || currency)) return finish(words.value, words.next, true);
  }
  return null;
}

/** Every amount in the sentence. A bare number counts only where nothing better is near, which the caller decides. */
export function amountsIn(tokens: readonly Token[]): Money[] {
  const found: Money[] = [];
  for (let at = 0; at < tokens.length; ) {
    const money = readAmount(tokens, at);
    if (money) found.push(money);
    at = money?.next ?? at + 1;
  }
  return found;
}

/** For an amount field, where a bare "28" means 28 rupiah, and "28rb" is understood too. */
export function parseAmount(input: string): number | null {
  const tokens = tokenize(input.replace(/[+=]/g, " "));
  const money = readAmount(tokens, 0);
  return money && money.next === tokens.length ? money.value : null;
}
