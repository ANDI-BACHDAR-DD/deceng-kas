# Deceng Kas

Personal finance that is as quick as a chat message: **[deceng-kas.vercel.app](https://deceng-kas.vercel.app)**. Type or say “kopi 28rb pakai GoPay, bensin 50rb tunai” and both are recorded. One number then says what is still safe to spend today. It works without a login and without internet. The interface is in Indonesian.

Part of a series with [Deceng PDF](https://deceng-pdf.vercel.app), [Deceng Media](https://deceng-media.vercel.app), [Deceng Link & QR](https://deceng-link-qr.vercel.app), [Deceng Brankas](https://deceng-brankas.vercel.app) and [Deceng Obat](https://deceng-obat.vercel.app).

| | What it does |
| --- | --- |
| [Home](https://deceng-kas.vercel.app) | Quick entry by text or voice, what is safe to spend today, wallets and transfers |
| [History](https://deceng-kas.vercel.app/transactions) | Every entry by month, with a search across all months |
| [Scan](https://deceng-kas.vercel.app/scan) | Reads receipts, QRIS confirmations and bank screenshots with Gemini |
| [Budgets](https://deceng-kas.vercel.app/budgets) | One limit for each category, from payday to payday |
| [Bills](https://deceng-kas.vercel.app/subscriptions) | Warns three days ahead, shows a calendar and what all subscriptions cost in a year |
| [Goals](https://deceng-kas.vercel.app/goals) | How much to set aside each month, and when a goal is reached at the present pace |
| [Analytics](https://deceng-kas.vercel.app/analytics) | Charts, and reports as Excel and PDF |
| [Several devices](https://deceng-kas.vercel.app/account) | Backup as a file, and an optional account that keeps devices alike |

The first visit opens with invented sample data. It lives in a database of its own and never mixes with real entries.

## How it fits together

```mermaid
flowchart LR
  subgraph device[Browser on this device]
    TX[Typed sentence] --> PA[Parser<br/>pure functions, offline]
    PA --> PV[Preview<br/>unsure amounts block saving]
    PV -- "a person confirms" --> ST[Store]
    FO[Forms] --> ST
    ST <--> DB[(IndexedDB<br/>sample and own data kept apart)]
    ST --> LE[Ledger<br/>balances are counted, never stored]
    LE --> SA[Safe to spend]
    LE --> EN[Budgets, bills, goals]
    LE --> RE[Report] --> XL[Excel and PDF<br/>made on the device]
    SW[Service worker] -. "opens every page offline" .-> ST
  end
  MI[Microphone] -- "speech service<br/>of the browser" --> TX
  PH[Photo of a receipt] -- "JPEG, made smaller" --> API[/api/ai/scan-receipt/]
  API -- "image and Zod schema" --> GE[Gemini]
  API --> PV
  DB <-. "own data only, after consent,<br/>last change wins" .-> SY[Sync engine] <-.-> SB[(Supabase<br/>schema deceng_kas<br/>row-level security)]
```

## Reading a sentence

[`src/lib/parse`](src/lib/parse) turns one sentence into any number of entries, on the device and without AI. The same sentence always gives the same result.

```text
Gajian masuk 12jt ke BCA, bayar listrik 450rb, beli kopi 28rb pakai QRIS GoPay, isi pertamax 50rb
```

| Note | Kind | Amount | Category | Wallet |
| --- | --- | --- | --- | --- |
| Gajian | Income | 12,000,000 | Salary | Bank BCA |
| Listrik | Expense | 450,000 | Bills | Bank BCA |
| Kopi | Expense | 28,000 | Food | GoPay & QRIS |
| Pertamax | Expense | 50,000 | Transport | Bank BCA |

- **Amounts** are read as people write them: `28rb`, `28k`, `1,5jt`, `Rp 1.250.000`, “lima puluh ribu”, “ceban”.
- **An unsure amount asks first.** “kopi 28” is offered as 28,000 and can't be saved until somebody agrees.
- **Days** such as “kemarin” or “tanggal 5” work, and so do transfers such as “topup GoPay 200rb dari BCA”.
- **Corrections are remembered.** A note that somebody filed under another category lands there the next time.
- **A payment finds its bill.** “bayar listrik 450rb” settles the electricity bill that is due, so its money isn't counted twice. One tick undoes that.
- **Speech** goes through the same parser. The browser turns voice into text, and the preview is the same.

## Safe to spend

```text
allowance today = (budget − spent since payday − open bills) ÷ days until payday
```

An example: 5,450,000 of budget, 2,097,000 spent, 625,000 of bills still open and 15 days to go make 181,866 for today. The code is in [`src/lib/money/safe.ts`](src/lib/money/safe.ts).

- **Payday starts the month.** Somebody paid on the 25th plans from the 25th to the 24th. A shorter month moves payday to its last day.
- **Open bills are set aside first**, also those that are overdue.
- **Money that isn't there can't be spent.** The balance of the wallets for daily life, without savings and less the open bills, is a second limit. The lower one counts, and it is the only one while no budget is set.
- **Today's number is fixed in the morning.** Spending takes from it but doesn't make it smaller by itself. Tomorrow's number is shown beside it.
- **A planned bill doesn't spoil a day.** It counts against the budget but not against the allowance of the day it is paid.
- **Always rounded down**, so that the days together never cost more than there is.

## Rules worth knowing

- **Whole rupiah.** Amounts are integers everywhere, from the parser to the database.
- **Balances are never stored.** They are the opening balance plus all entries. Correcting a balance therefore moves the opening balance and leaves the history alone.
- **Transfers are neutral.** Moving money between wallets, or into a goal, changes two balances and neither income nor expenses.
- **A bill is paid once.** The id of a payment is made of the bill and its due date, so two phones that pay the same bill record it once.
- **Most things can be taken back** for a few seconds after saving.

## Scanning a receipt

A photo is made smaller in the browser, which also drops its location data. Gemini reads it through the Vercel AI SDK, and the answer has to match a strict Zod schema. What can't be read stays empty. The app adds up the lines itself and says when they don't match the total, and it warns when the same purchase seems to be recorded already. Nothing is saved without a press of a button.

Without a key the three sample receipts still work from built-in answers. They are invented, and [`scripts/samples/receipts.html`](scripts/samples/receipts.html) draws them.

## Reports

Excel files carry real formulas, so the totals follow when somebody edits a cell. Notes that begin like a formula are written as text. The PDF has the balances, the budgets and every entry of the month. Both are made on the device and also work offline.

Expense bars are striped as well as coloured, because red and green alone look alike to some people. Every chart can be read as a table, too.

## Privacy

Everything is stored in the browser of the device, and clearing the data of the browser clears it. Three things can leave it, each only after somebody asks for it:

- **A photo of a receipt** goes through this site to Google Gemini. The site neither stores nor logs it, and Google handles it under the terms of the API key.
- **Dictation** is turned into text by the browser, which often uses a server of its maker.
- **The books** go to Supabase when somebody signs in and turns the sync on.

The sync is **not end-to-end encrypted**. Only the owner can read the rows through the API, but whoever runs the database could technically read them, and the page says so before the switch. Deleted entries lose their amount and note on the server at once. The sample data and photos are never synced.

The Content-Security-Policy lets the page talk to its own site and to the configured Supabase project, and to nobody else. The endpoint for receipts accepts requests from this site only, looks at the first bytes of a file instead of its name, and limits how often one visitor and all visitors together may ask.

## Run it

Node.js 22 or newer.

```bash
npm install
npm run dev
npm run typecheck && npm run lint && npm test && npm run build
```

The app runs without environment variables. All of them are optional, and [`.env.example`](.env.example) lists them:

| Variable | Meaning | Visible in the browser |
| --- | --- | --- |
| `GEMINI_API_KEY` | Key from [Google AI Studio](https://aistudio.google.com/apikey), for scanning photos | No, keep it secret |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` by default | No |
| `NEXT_PUBLIC_SUPABASE_URL` | Address of the Supabase project, for the sync | Yes, meant to be |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Publishable key of that project | Yes, meant to be |

Never add the service role key. It ignores row-level security, and the app has no use for it.

### Supabase

1. Run the files in [`supabase/migrations`](supabase/migrations) in their order, in the SQL editor or with the Supabase CLI. They create a schema of their own, so the project can be shared with other apps.
2. Under *Authentication → URL Configuration*, add `https://<your-domain>/auth/callback` to the redirect URLs.
3. Set the two `NEXT_PUBLIC_` variables and build again, because they are part of the build.

### Vercel

Import the repository. No setting has to change. Add the variables you want under *Settings → Environment Variables* and deploy again. HTTPS, which the camera, the microphone and the installation need, is there from the start.

## Install it on a phone

- **Android, Chrome or Edge:** open *Lainnya* and press *Pasang di perangkat*, or *Install app* in the menu of the browser. A long press on the icon offers quick entry and the scanner.
- **iPhone, Safari:** *Share → Add to Home Screen*. Safari keeps the data of an installed app apart from that of the browser, so install it before writing down anything, or move the entries with a backup.
- **Computer:** the install button in the address bar.

After the first visit every page opens without internet. Scanning photos and, in most browsers, dictation still need it.

## Tests

`npm test` covers the parser, money rules for every day of two years, budgets and bills across short months, the reports cell by cell, the scanner and its guard, and the sync between two devices. The migrations run in an embedded PostgreSQL, where one account tries to read and change the rows of another. GitHub Actions runs lint, types, tests and a production build on every push.

## Built with

Next.js 15, React 19, TypeScript, Tailwind CSS 4, Radix UI, Framer Motion, Zustand, IndexedDB, Recharts, SheetJS, jsPDF, Vercel AI SDK, Zod and Supabase.

SheetJS comes from [`@e965/xlsx`](https://www.npmjs.com/package/@e965/xlsx), which republishes the current release. The package named `xlsx` on npm stopped at 0.18.5 and has known vulnerabilities.

The numbers are a help for planning and not financial advice.

---

Designed and built by [Andi Bachdar Dachlan Daimina](https://andi-bachdar-dd.vercel.app) · [LinkedIn](https://www.linkedin.com/in/andi-bachdar-dd-62084a380)
