import { addDays, addMonths, dateIn, lengthOf, monthOf } from "@/lib/money/days";
import { isExpenseCategory, isIncomeCategory, type Category, type Kind, type Transaction, type Wallet } from "@/lib/money/types";
import { amountsIn, tokenize, type Money, type Token } from "./amount";
import { BRANDS, CASH_WORDS, COMES_IN, DRAWS, EXPENSE_WORDS, GOES_OUT, INCOME_WORDS, MOVES, QRIS_WORDS, SAVES, SAVING_WORDS } from "./lexicon";

export type Doubt = "AMOUNT" | "WALLET" | "WALLET_UNKNOWN" | "TO_WALLET";
export type Item = {
  kind: Kind;
  amount: number;
  category: Category | null;
  wallet_id: string | null;
  to_wallet_id: string | null;
  note: string;
  day: string;
  /** What a person should look at. An unsure amount has to be confirmed. */
  doubts: Doubt[];
  /** A bank or e-wallet that was named and isn't among the wallets. */
  unknown: string | null;
};
export type Known = {
  wallets: readonly Pick<Wallet, "id" | "name" | "kind">[];
  today: string;
  /** The wallet to take when none is named. */
  fallback: string | null;
  /** Earlier entries, newest first. What somebody corrected once is read correctly the next time. */
  past?: readonly Pick<Transaction, "kind" | "note" | "category">[];
};

type Phrase = readonly string[];
const words = (text: string): Phrase => tokenize(text).map((token) => token.text);
const at = (tokens: readonly Token[], phrase: Phrase, from: number) => phrase.every((word, index) => tokens[from + index]?.text === word);
type Span = [from: number, next: number];
function find(tokens: readonly Token[], phrase: Phrase, from = 0, until = tokens.length): Span | null {
  for (let index = from; index + phrase.length <= until; index += 1) if (at(tokens, phrase, index)) return [index, index + phrase.length];
  return null;
}
const compile = (list: readonly string[]) => list.map(words).sort((a, b) => b.length - a.length);
const [IN, OUT, MOVE, SAVE, DRAW, CASH, SAVING, QRIS] = [COMES_IN, GOES_OUT, MOVES, SAVES, DRAWS, CASH_WORDS, SAVING_WORDS, QRIS_WORDS].map(compile) as [Phrase[], Phrase[], Phrase[], Phrase[], Phrase[], Phrase[], Phrase[], Phrase[]];
const any = (tokens: readonly Token[], phrases: readonly Phrase[]): Span | null => {
  for (const phrase of phrases) {
    const span = find(tokens, phrase);
    if (span) return span;
  }
  return null;
};
const EXPENSES = EXPENSE_WORDS.map(([word, category]) => [words(word), category] as const);
const INCOMES = INCOME_WORDS.map(([word, category]) => [words(word), category] as const);
/** "Ngopi", "kopinya" and "kopi-kopi" are all coffee. */
const bare = (word: string) => word.replace(/^(\p{L}+)-\1$/u, "$1").replace(/(?<=\p{L}{3})nya$/u, "");

/** The longest phrase wins, and among equally long ones the first in the sentence: "susu anak" is for the child, "susu" is food. */
function categorise<T extends Category>(tokens: readonly Token[], list: readonly (readonly [Phrase, T])[]): T | null {
  const plain = tokens.map((token) => ({ ...token, text: bare(token.text) }));
  let best: { category: T; length: number; from: number } | null = null;
  for (const [phrase, category] of list) {
    const span = find(plain, phrase) ?? find(tokens, phrase);
    if (span && (!best || phrase.length > best.length || (phrase.length === best.length && span[0] < best.from))) best = { category, length: phrase.length, from: span[0] };
  }
  return best?.category ?? null;
}

/* Wallets */

const PLAIN = new Set(["bank", "dompet", "rekening", "rek", "wallet", "e-wallet", "ewallet", "saldo", "uang", "akun", "dan", "and", "untuk", "utama", "kartu", "qris", "tabungan", "dana", "darurat", "studi"]);
type Handle = { id: string; phrases: Phrase[] };
/** All the ways in which somebody may call each wallet. The full name comes first, then single words of it, then other names of the same brand. */
function handles(wallets: Known["wallets"]): Handle[] {
  const byWord = new Map<string, number>();
  const named = wallets.map((wallet) => ({ wallet, own: words(wallet.name).filter((word) => /\p{L}/u.test(word)) }));
  for (const { own } of named) for (const word of new Set(own)) byWord.set(word, (byWord.get(word) ?? 0) + 1);
  return named.map(({ wallet, own }) => {
    const phrases: Phrase[] = [own];
    // A word that two wallets share, such as "Mandiri", names neither of them alone.
    for (const word of own) if (!PLAIN.has(word) && word.length > 1 && byWord.get(word) === 1) phrases.push([word]);
    for (const names of Object.values(BRANDS)) if (names.some((name) => own.includes(name)) && (byWord.get(names[0]!) ?? 0) <= 1) phrases.push(...names.map(words));
    if (own.length === 1) phrases.push(own);
    return { id: wallet.id, phrases: phrases.filter((phrase) => phrase.length > 0).sort((a, b) => b.length - a.length) };
  });
}
type Mention = { id: string | null; brand: string | null; span: Span; role: "FROM" | "TO" | null };

const FROM = new Set(["dari", "pakai", "pake", "dengan", "via", "lewat", "dgn", "pk", "from", "with", "using", "by", "di"]);
const TO = new Set(["ke", "to", "into"]);

/** Every wallet that the words name, with the small word before it that says in which direction the money went. */
function mentions(tokens: readonly Token[], known: Known, names: readonly Handle[]): Mention[] {
  const found: Mention[] = [];
  const free = (span: Span) => found.every((other) => span[1] <= other.span[0] || span[0] >= other.span[1]);
  const add = (id: string | null, brand: string | null, span: Span) => {
    if (!free(span)) return;
    let from = span[0];
    // "qris gopay", "saldo bca", "rekening mandiri"
    while (from > 0 && ["qris", "saldo", "rekening", "rek", "bank", "e-wallet", "ewallet", "kartu", "dompet", "tabungan"].includes(tokens[from - 1]!.text) && free([from - 1, from])) from -= 1;
    const before = tokens[from - 1]?.text ?? "";
    const role = TO.has(before) ? "TO" : FROM.has(before) ? "FROM" : null;
    found.push({ id, brand, span: [role ? from - 1 : from, span[1]], role });
  };
  const all = names.flatMap(({ id, phrases }) => phrases.map((phrase) => ({ id, phrase }))).sort((a, b) => b.phrase.length - a.phrase.length);
  for (const { id, phrase } of all) for (let span = find(tokens, phrase); span; span = find(tokens, phrase, span[1])) add(id, null, span);
  const only = (kind: Wallet["kind"]) => {
    const some = known.wallets.filter((wallet) => wallet.kind === kind);
    return some.length > 0 ? some[0]!.id : null;
  };
  // "Tunai", "tabungan" and "qris" mean the first wallet of that kind.
  for (const [phrases, kind] of [[CASH, "CASH"], [SAVING, "SAVINGS"], [QRIS, "EWALLET"]] as const) {
    const id = only(kind);
    if (!id) continue;
    for (const phrase of phrases) for (let span = find(tokens, phrase); span; span = find(tokens, phrase, span[1])) if (free(span)) add(id, null, span);
  }
  // A brand without a wallet. "Dana darurat" is a goal and "dana" alone may be a common word, so DANA needs "pakai" or "ke" before it.
  for (const [brand, others] of Object.entries(BRANDS)) for (const other of others) {
    const span = find(tokens, words(other));
    if (!span || !free(span)) continue;
    const before = tokens[span[0] - 1]?.text ?? "";
    if (["dana", "tri", "wise", "blu", "octo", "permata"].includes(other) && !(FROM.has(before) || TO.has(before))) continue;
    add(null, brand, span);
  }
  return found.sort((a, b) => a.span[0] - b.span[0]);
}

/* Days */

const WEEKDAYS = [["minggu", "ahad", "sunday"], ["senin", "monday"], ["selasa", "tuesday"], ["rabu", "wednesday"], ["kamis", "thursday"], ["jumat", "jum'at", "friday"], ["sabtu", "saturday"]];
const MONTHS = [["januari", "jan", "january"], ["februari", "feb", "february"], ["maret", "mar", "march"], ["april", "apr"], ["mei", "may"], ["juni", "jun", "june"], ["juli", "jul", "july"], ["agustus", "agu", "agt", "august", "aug"], ["september", "sep", "sept"], ["oktober", "okt", "october", "oct"], ["november", "nov"], ["desember", "des", "december", "dec"]];
/** The last time this date came round. Nobody writes down what they will spend next week. */
const latest = (month: string, date: number, today: string, step: 1 | 12): string | null => {
  for (let back = 0; back <= 24; back += step) {
    const candidate = addMonths(month, -back);
    if (date <= lengthOf(candidate) && dateIn(candidate, date) <= today) return dateIn(candidate, date);
  }
  return null;
};
function dayIn(tokens: readonly Token[], today: string): { day: string; span: Span } | null {
  const month = monthOf(today);
  for (let index = 0; index < tokens.length; index += 1) {
    const word = tokens[index]!.text;
    const next = tokens[index + 1]?.text ?? "";
    const third = tokens[index + 2]?.text ?? "";
    const number = /^\d{1,2}$/.test(word) ? Number(word) : null;
    if (word === "kemarin" || word === "kemaren" || word === "yesterday") return next === "lusa" ? { day: addDays(today, -2), span: [index, index + 2] } : { day: addDays(today, -1), span: [index, index + (["pagi", "siang", "sore", "malam"].includes(next) ? 2 : 1)] };
    if (word === "tadi" || word === "today") return next === "malam" ? { day: addDays(today, -1), span: [index, index + 2] } : { day: today, span: [index, index + (["pagi", "siang", "sore"].includes(next) ? 2 : 1)] };
    if (word === "last" && next === "night") return { day: addDays(today, -1), span: [index, index + 2] };
    if (word === "hari" && next === "ini") return { day: today, span: [index, index + 2] };
    if (number !== null && (next === "hari" || next === "days" || next === "day") && ["lalu", "yang", "yg", "ago"].includes(third)) return { day: addDays(today, -number), span: [index, index + (third.startsWith("y") && third !== "yesterday" ? 4 : 3)] };
    if (["tanggal", "tgl", "tg"].includes(word) && /^\d{1,2}$/.test(next)) {
      const named = MONTHS.findIndex((names) => names.includes(third));
      const day = named >= 0 ? latest(`${today.slice(0, 4)}-${String(named + 1).padStart(2, "0")}`, Number(next), today, 12) : latest(month, Number(next), today, 1);
      if (day) return { day, span: [index, index + (named >= 0 ? 3 : 2)] };
    }
    if (number !== null && number >= 1 && number <= 31) {
      const named = MONTHS.findIndex((names) => names.includes(next));
      const day = named >= 0 ? latest(`${today.slice(0, 4)}-${String(named + 1).padStart(2, "0")}`, number, today, 12) : null;
      if (day) return { day, span: [index, index + 2] };
      if (next === "/" && /^\d{1,2}$/.test(third) && Number(third) >= 1 && Number(third) <= 12) {
        const slashed = latest(`${today.slice(0, 4)}-${third.padStart(2, "0")}`, number, today, 12);
        if (slashed) return { day: slashed, span: [index, index + 3] };
      }
    }
    const named = WEEKDAYS.findIndex((names) => names.includes(word));
    // "Senin makan 30rb" names a day, and so does "Senin lalu". "Sedekah jumat" doesn't, and "minggu" also means a week.
    if (named >= 0 && (tokens[index - 1]?.text === "hari" || tokens[index - 1]?.text === "on" || ["lalu", "kemarin", "kemaren"].includes(next) || (index === 0 && word !== "minggu"))) {
      const now = new Date(`${today}T00:00:00Z`).getUTCDay();
      const back = (now - named + 7) % 7 || 7;
      const before = tokens[index - 1]?.text === "hari" || tokens[index - 1]?.text === "on" ? 1 : 0;
      return { day: addDays(today, back === 7 && !["lalu", "kemarin", "kemaren"].includes(next) ? 0 : -back), span: [index - before, index + (["lalu", "kemarin", "kemaren"].includes(next) ? 2 : 1)] };
    }
  }
  return null;
}

/* Pieces */

const HARD = new Set([",", ";", "\n", "."]);
const SOFT = new Set(["dan", "terus", "lalu", "trus", "sama", "plus", "and", "then", "+", "&", "kemudian", "juga"]);
type Piece = { tokens: Token[]; money: Money | null };
const cut = (tokens: readonly Token[], from: number, next: number): Token[] => tokens.slice(from, next);

/** Cuts the sentence so that every piece holds one amount and the words that belong to it. */
function pieces(tokens: readonly Token[], known: Known, names: readonly Handle[]): Piece[] {
  const all = amountsIn(tokens);
  // A bare "28" is an amount only where its part of the sentence has none that says so itself.
  const parts: Span[] = [];
  let start = 0;
  tokens.forEach((token, index) => {
    if (HARD.has(token.text) && !all.some((money) => index >= money.from && index < money.next)) {
      parts.push([start, index]);
      start = index + 1;
    }
  });
  parts.push([start, tokens.length]);

  const out: Piece[] = [];
  let waiting: Token[] = [];
  const isAside = (rest: readonly Token[]) => {
    // Only a wallet or a day, such as "pakai gopay": it belongs to what came before.
    const taken = new Set<number>();
    for (const { span } of mentions(rest, known, names)) for (let i = span[0]; i < span[1]; i += 1) taken.add(i);
    const day = dayIn(rest, known.today);
    if (day) for (let i = day.span[0]; i < day.span[1]; i += 1) taken.add(i);
    return rest.length > 0 && rest.every((token, i) => taken.has(i) || SOFT.has(token.text) || FROM.has(token.text) || TO.has(token.text) || ["semua", "semuanya", "all", "bayar", "bayarnya"].includes(token.text) || !/[\p{L}\d]/u.test(token.text));
  };

  for (const [from, next] of parts) {
    const inside = all.filter((money) => money.from >= from && money.next <= next);
    const sure = inside.filter((money) => money.sure);
    const amounts = sure.length > 0 ? sure : inside.slice(-1);
    const part = cut(tokens, from, next);
    if (amounts.length === 0) {
      if (part.length === 0) continue;
      // "sabun, sampo, odol 45rb" is one purchase. "kopi 28rb, tunai" names the wallet afterwards.
      if (out.length > 0 && waiting.length === 0 && isAside(part)) out.at(-1)!.tokens.push(...part);
      else waiting.push(...part, ...cut(tokens, next, next + 1));
      continue;
    }
    const leads = amounts[0]!.from === from || (amounts.length > 1 && cut(tokens, from, amounts[0]!.from).every((token) => SOFT.has(token.text)));
    let cursor = from;
    amounts.forEach((money, index) => {
      const after = amounts[index + 1];
      let end = after ? (leads ? after.from : money.next) : next;
      if (after && !leads) {
        // What follows an amount belongs to it only as far as it names a wallet or a day.
        for (let reach = money.next + 1; reach <= after.from; reach += 1) if (isAside(cut(tokens, money.next, reach))) end = reach;
        // The small word that begins the next item.
        while (end > money.next && (SOFT.has(tokens[end - 1]!.text) || FROM.has(tokens[end - 1]!.text) || TO.has(tokens[end - 1]!.text) || tokens[end - 1]!.text === "bayar")) end -= 1;
      }
      const shift = (value: number) => value - cursor;
      const own = cut(tokens, cursor, end);
      out.push({ tokens: [...waiting, ...own], money: { ...money, from: shift(money.from) + waiting.length, next: shift(money.next) + waiting.length } });
      waiting = [];
      cursor = end;
    });
  }
  return out;
}

const FILLER = new Set(["beli", "bayar", "bayarin", "isi", "buat", "untuk", "bought", "buy", "pay", "paid", "for", "spent", "on", "the", "a", "an", "tadi", "yang", "yg", "di", "ke", "dari", "pakai", "pake", "dengan", "via", "sebesar", "seharga", "harga", "habis", "total", "totalnya", "masuk", "keluar", "aku", "saya", "i", "and", "dan", "terus", "lalu", "trus", "sama", "plus", "then", "juga", "kemudian", "of", "from", "with", "to", "my", "got", "at", "rp", "dapat", "dapet", "terima", "tolong", "catat", "catatkan", "received", "receive", "semua", "semuanya", "all"]);
/** Ways of paying, when they stand at the end: "bayar kos 1jt transfer". */
const LATE = new Set(["transfer", "tf", "trf", "debit", "kredit", "langsung"]);
const EDGE = /[\p{L}\d]/u;
/** Short names that everybody writes in capitals. */
const CAPITALS = /(?<![\p{L}\d])(bpjs|pln|pdam|krl|mrt|lrt|kai|spbu|kfc|mcd|hp|bbm|ukt|spp|thr|kpr|stnk|ipl|bca|bri|bni|bsi|btn|ovo|xl|atm|sd|smp|sma)(?![\p{L}\d])/giu;
/** What is left once amount, wallet and day are taken out, in the spelling in which it was typed. */
function noteOf(tokens: readonly Token[], taken: ReadonlySet<number>, input: string): string {
  let kept = tokens.flatMap((token, index) => (taken.has(index) ? [] : [{ ...token, index }]));
  const trims = (token: Token | undefined) => token !== undefined && (!EDGE.test(token.text) || FILLER.has(token.text));
  while (kept.length > 0 && trims(kept[0])) kept = kept.slice(1);
  while (kept.length > 0 && (trims(kept.at(-1)) || (kept.length > 1 && LATE.has(kept.at(-1)!.text)))) kept = kept.slice(0, -1);
  let text = "";
  kept.forEach((token, order) => {
    const before = kept[order - 1];
    const gap = before && token.index === before.index + 1 ? input.slice(before.end, token.start) : before ? " " : "";
    text += (/[,;]/.test(token.text) ? "" : gap) + input.slice(token.start, token.end);
  });
  const clean = text.replace(/\s+/g, " ").replace(/,(?=\S)/g, ", ").trim();
  return clean ? (clean[0]!.toUpperCase() + clean.slice(1)).replace(CAPITALS, (name) => name.toUpperCase()).slice(0, 140) : "";
}
export const sameNote = (note: string): string => note.toLowerCase().replace(/[^\p{L}\d]+/gu, " ").trim();

/** Turns one sentence into entries. It runs on the device, needs no network and always gives the same answer. */
export function parse(input: string, known: Known): Item[] {
  const tokens = tokenize(input);
  const names = handles(known.wallets);
  const found = pieces(tokens, known, names);
  let running = known.today;
  const items = found.flatMap(({ tokens: own, money }, order): Item[] => {
    if (!money) return [];
    const taken = new Set<number>();
    const take = ([from, next]: Span) => {
      for (let index = from; index < next; index += 1) taken.add(index);
    };
    take([money.from, money.next]);
    const rest = own.map((token, index) => (taken.has(index) ? { ...token, text: "\u0000" } : token));
    const when = dayIn(rest, known.today);
    if (when) {
      take(when.span);
      // A day at the beginning holds for what follows: "Kemarin makan 30rb, bensin 50rb". One at the end holds for its own item.
      if (order === 0 && when.span[0] === 0) running = when.day;
    }
    const day = when?.day ?? running;

    const said = mentions(rest, known, names);
    const comes = any(rest, IN);
    const leaves = any(rest, OUT);
    // "Got paid" is no payment, although "paid" is one.
    const bye = leaves && comes && leaves[0] >= comes[0] && leaves[1] <= comes[1] ? null : leaves;
    const move = any(rest, MOVE);
    const save = any(rest, SAVE);
    const draw = any(rest, DRAW);
    const from = said.find((mention) => mention.role === "FROM");
    const to = said.find((mention) => mention.role === "TO");
    const cash = known.wallets.find((wallet) => wallet.kind === "CASH")?.id ?? null;
    const savings = known.wallets.find((wallet) => wallet.kind === "SAVINGS")?.id ?? null;

    // Salaries arrive at a bank, and that is also where money for the other pockets comes from.
    const bankOr = (not: string | null) => known.wallets.find((wallet) => wallet.kind === "BANK" && wallet.id !== not)?.id ?? (known.fallback !== not ? known.fallback : (known.wallets.find((wallet) => wallet.id !== not)?.id ?? null));

    // Between own wallets. "Transfer 500rb ke ibu" names no own wallet as its goal, so it is an expense.
    let transfer: { source: string | null; target: string | null } | null = null;
    if (move) {
      const target = to?.id ?? (save ? savings : null) ?? (draw ? cash : null) ?? (/^(top|topup|top-up|isi|setor|deposit)$/.test(own[move[0]]!.text) ? (said.find((mention) => mention.role === null && mention.span[0] >= move[1] && mention.span[0] <= move[1] + 1)?.id ?? null) : null);
      const source = from?.id ?? said.find((mention) => mention.id !== null && mention.id !== target && mention.role !== "TO")?.id ?? null;
      if (target) transfer = { source: source === target ? null : source, target };
    }
    const doubts: Doubt[] = money.sure ? [] : ["AMOUNT"];
    const amount = money.sure ? money.value : money.value * 1000;
    if (transfer) {
      const source = transfer.source ?? bankOr(transfer.target);
      if (!transfer.source) doubts.push("WALLET");
      const label = save ? "Menabung" : draw && transfer.target === cash ? "Tarik tunai" : "Transfer antardompet";
      return [{ kind: "TRANSFER", amount, category: null, wallet_id: source, to_wallet_id: transfer.target, note: label, day, doubts, unknown: null }];
    }

    // "Top up OVO" without a wallet of that name: the money leaves the books, and the note keeps saying where it went.
    const elsewhere = move ? said.find((mention) => mention.id === null && mention.role !== "FROM") : undefined;
    for (const mention of said) if (mention !== elsewhere) take(mention.span);
    const words = own.filter((_, index) => !taken.has(index));
    const note = noteOf(own, taken, input);
    const own_ = known.past?.find((row) => row.note !== "" && row.kind !== "TRANSFER" && sameNote(row.note) === sameNote(note));
    // "Bayar" and "beli" weigh more than "gaji" and "bonus": whoever pays a salary spends money.
    const kind: Kind = comes && !bye ? "INCOME" : bye || !own_ ? "EXPENSE" : own_.kind;
    const past = own_ && own_.kind === kind ? own_.category : null;
    const category: Category = kind === "INCOME" ? ((isIncomeCategory(past) ? past : null) ?? categorise(rest, INCOMES) ?? "OTHER_INCOME") : ((isExpenseCategory(past) ? past : null) ?? categorise(words, EXPENSES) ?? categorise(rest, EXPENSES) ?? "OTHER");
    const wallet = (kind === "INCOME" ? (to ?? said.find((mention) => mention.role === null) ?? said[0]) : (from ?? said.find((mention) => mention.role === null && mention !== elsewhere) ?? said.find((mention) => mention !== elsewhere))) ?? null;
    const unknown = elsewhere?.brand ?? (wallet && !wallet.id ? wallet.brand : null);
    if (unknown) doubts.push("WALLET_UNKNOWN");
    if (!wallet) doubts.push("WALLET");
    return [{ kind, amount, category, wallet_id: wallet?.id ?? (kind === "INCOME" && !wallet ? bankOr(null) : known.fallback), to_wallet_id: null, note, day, doubts, unknown }];
  });

  // "…, semuanya pakai gopay" speaks for every item that names no wallet itself.
  if (tokens.some((token) => token.text === "semua" || token.text === "semuanya" || token.text === "all") && items.length > 1) {
    const last = items.at(-1)!;
    if (!last.doubts.includes("WALLET") && last.wallet_id) for (const item of items) if (item.doubts.includes("WALLET") && item.kind !== "TRANSFER") {
      item.wallet_id = last.wallet_id;
      item.doubts = item.doubts.filter((doubt) => doubt !== "WALLET");
    }
  }
  return items;
}
