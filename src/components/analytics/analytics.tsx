"use client";

import { ChevronLeft, ChevronRight, FileSpreadsheet, FileText } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Money } from "@/components/ui/money";
import { Outline } from "@/components/ui/outline";
import { PageTitle } from "@/components/ui/page-title";
import { useBooks, useDay } from "@/hooks/use-books";
import { addMonths, lengthOf, monthName, monthOf } from "@/lib/money/days";
import { percent } from "@/lib/money/format";
import { byCategory, inMonth, months } from "@/lib/money/ledger";
import { CATEGORY_NAMES } from "@/lib/money/names";
import { reportOf, velocity } from "@/lib/report/report";
import { fileName, saveBlob } from "@/lib/save";
import { useKas } from "@/stores/kas";
import { Donut, MonthsChart, MonthsLegend, useHues, VelocityChart } from "./charts";

const head = "text-lg font-semibold tracking-[-0.02em]";
const card = "glass rounded-3xl p-5 sm:p-7";

export function Analytics() {
  useBooks();
  const { books, phase, say, space } = useKas();
  const today = useDay();
  const now = monthOf(today);
  const [month, setMonth] = useState(now);
  const [busy, setBusy] = useState<"XLSX" | "PDF" | null>(null);
  const [table, setTable] = useState(false);
  const hues = useHues();
  const report = useMemo(() => reportOf(books, month), [books, month]);
  const speed = useMemo(() => velocity(books, month, today), [books, month, today]);
  // The bars stay where they are while somebody walks through the last six months.
  const row = useMemo(() => months(books.transactions, month < addMonths(now, -5) ? month : now, 6), [books.transactions, month, now]);
  const last = addMonths(month, -1);
  const before = useMemo(() => new Map(byCategory(inMonth(books.transactions, last)).map((slice) => [slice.category, slice.amount])), [books.transactions, last]);
  if (phase === "loading") return <Outline title="Analitik" />;

  const point = speed.findLast((entry) => entry.now !== null);
  const gap = point && point.before ? point.now! - point.before : null;
  const running = month === now && Number(today.slice(8)) < lengthOf(month);

  async function save(kind: "XLSX" | "PDF") {
    setBusy(kind);
    try {
      const name = fileName("deceng-kas", space === "demo" ? "contoh" : "laporan", month);
      if (kind === "XLSX") saveBlob(await (await import("@/lib/report/xlsx")).reportXlsx(report), `${name}.xlsx`);
      else saveBlob(await (await import("@/lib/report/pdf")).reportPdf(report, today), `${name}.pdf`);
      say(`Laporan ${monthName(month)} tersimpan di unduhan.`);
    } catch {
      say("Laporan belum bisa dibuat. Muat ulang halaman, lalu coba lagi.", "bad");
    } finally {
      setBusy(null);
    }
  }
  return (
    <>
      <PageTitle title="Analitik">
        <Button disabled={busy !== null} onClick={() => void save("XLSX")}><FileSpreadsheet />{busy === "XLSX" ? "Menyiapkan" : "Unduh Excel"}</Button>
        <Button disabled={busy !== null} onClick={() => void save("PDF")}><FileText />{busy === "PDF" ? "Menyiapkan" : "Unduh PDF"}</Button>
      </PageTitle>
      <div className="mb-6 flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="flex items-center gap-1 rounded-xl border border-line-strong bg-raised p-0.5" role="group" aria-label="Bulan laporan">
          <Button variant="ghost" size="sm" aria-label="Bulan sebelumnya" onClick={() => setMonth(addMonths(month, -1))}><ChevronLeft /></Button>
          <span aria-live="polite" className="min-w-36 text-center text-body font-semibold">{monthName(month)}</span>
          <Button variant="ghost" size="sm" aria-label="Bulan berikutnya" disabled={month >= now} onClick={() => setMonth(addMonths(month, 1))}><ChevronRight /></Button>
        </div>
      </div>
      <dl className="mb-8 grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3 [&_dd]:mt-1 [&_dd]:text-[clamp(1.125rem,5vw,1.75rem)] [&_dd]:leading-tight [&_dd]:font-semibold [&_dd]:tracking-[-0.03em] [&_dt]:text-note [&_dt]:text-muted">
        <div><dt>Masuk</dt><dd><Money amount={report.income} className="text-mint-ink" /></dd></div>
        <div><dt>Keluar</dt><dd><Money amount={report.expense} /></dd></div>
        <div><dt>{report.net >= 0 ? "Bisa disisihkan" : "Kurang"}{report.income > 0 && report.net >= 0 ? `, ${percent(report.net, report.income)}% dari pemasukan` : ""}</dt><dd><Money amount={report.net} className={report.net < 0 ? "text-coral-ink" : undefined} /></dd></div>
      </dl>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:grid-cols-2">
        <section aria-labelledby="enam" className={`${card} xl:col-span-2`}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2"><h2 id="enam" className={head}>Enam bulan</h2><MonthsLegend /></div>
          <MonthsChart data={row} chosen={month} onChoose={setMonth} />
          <button type="button" aria-expanded={table} onClick={() => setTable((old) => !old)} className="mt-3 min-h-9 rounded-lg text-note font-semibold text-indigo-ink">{table ? "Tutup tabel" : "Lihat sebagai tabel"}</button>
          {table ? <div className="overflow-x-auto"><table className="mt-2 w-full min-w-[30rem] text-left text-note"><thead className="text-muted"><tr className="border-b"><th className="py-2 font-medium">Bulan</th>{["Masuk", "Keluar", "Selisih"].map((name) => <th key={name} className="py-2 text-right font-medium">{name}</th>)}</tr></thead><tbody>{row.map((entry) => <tr key={entry.month} className="border-b last:border-0"><th scope="row" className="py-2 font-semibold">{monthName(entry.month)}</th>{[entry.income, entry.expense, entry.net].map((amount, at) => <td key={at} className="py-2 text-right"><Money amount={amount} /></td>)}</tr>)}</tbody></table></div> : null}
        </section>

        <section aria-labelledby="kategori" className={card}>
          <h2 id="kategori" className={head}>Ke mana uangnya pergi</h2>
          {report.spending.length === 0 ? <p className="mt-3 text-body text-muted">Belum ada pengeluaran di {monthName(month)}.</p> : (
            <>
              <div className="my-6"><Donut data={report.spending}><span className="text-note text-muted">Keluar</span><Money amount={report.expense} className="text-lg font-semibold" /></Donut></div>
              <ul className="divide-y">{report.spending.map((slice) => {
                const old = before.get(slice.category) ?? 0;
                const change = slice.amount - old;
                return <li key={slice.category} className="flex items-center gap-3 py-2.5 text-body"><span aria-hidden="true" className="size-3 shrink-0 rounded-[4px]" style={{ background: hues[slice.category] }} /><span className="min-w-0 flex-1"><span className="block truncate font-semibold">{CATEGORY_NAMES[slice.category]}</span><span className="text-note text-muted">{old === 0 ? "Bulan lalu tidak ada" : change === 0 ? "Sama dengan bulan lalu" : <>{change > 0 ? "Naik" : "Turun"} <Money amount={Math.abs(change)} /> dari bulan lalu</>}</span></span><span className="text-right"><Money amount={slice.amount} className="block" /><span className="font-mono text-note text-muted tabular-nums">{percent(slice.amount, report.expense)}%</span></span></li>;
              })}</ul>
            </>
          )}
        </section>

        <section aria-labelledby="laju" className={card}>
          <h2 id="laju" className={head}>Laju belanja</h2>
          <p className="mt-2 text-body text-pretty text-muted">{gap === null ? "Pengeluaran dijumlahkan dari hari ke hari." : gap === 0 ? "Sama persis dengan bulan lalu." : <>{running ? "Sampai hari ini" : "Sebulan penuh"} <b className={`font-semibold ${gap > 0 ? "text-coral-ink" : "text-mint-ink"}`}><Money amount={Math.abs(gap)} /> {gap > 0 ? "lebih banyak" : "lebih sedikit"}</b> dari bulan sebelumnya{running ? " pada tanggal yang sama" : ""}.</>}</p>
          <div className="mt-5"><VelocityChart data={speed} month={month} before={last} /></div>
          <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-note text-muted"><li className="flex items-center gap-2"><span aria-hidden="true" className="h-0.5 w-5 rounded-full bg-indigo" />{monthName(month)}</li><li className="flex items-center gap-2"><span aria-hidden="true" className="w-5 border-t-2 border-dashed border-faint" />{monthName(last)}</li></ul>
          <dl className="mt-6 grid grid-cols-2 gap-4 border-t pt-5 text-note [&_dd]:mt-0.5 [&_dd]:text-body [&_dd]:font-semibold [&_dt]:text-muted">
            <div><dt>Rata-rata sehari</dt><dd><Money amount={Math.round(report.expense / (point?.date ?? lengthOf(month)))} /></dd></div>
            <div><dt>Transaksi</dt><dd className="font-mono tabular-nums">{report.rows.length}</dd></div>
          </dl>
        </section>
      </div>
    </>
  );
}
