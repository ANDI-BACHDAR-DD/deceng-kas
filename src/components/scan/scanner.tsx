"use client";

import { Camera, CircleAlert, ImagePlus, Sparkles } from "lucide-react";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState, type ChangeEvent } from "react";
import { Button } from "@/components/ui/button";
import { Outline } from "@/components/ui/outline";
import { PageTitle } from "@/components/ui/page-title";
import { useBooks, useDay } from "@/hooks/use-books";
import { shrink } from "@/lib/scan/photo";
import { SAMPLES } from "@/lib/scan/samples";
import { ReceiptReading, toScan } from "@/lib/scan/shape";
import { cn } from "@/lib/utils";
import { startEntry } from "@/stores/entry";
import { useKas } from "@/stores/kas";
import { Result } from "./result";
import { Viewfinder } from "./viewfinder";

type State = { kind: "idle" } | { kind: "scanning" } | { kind: "failed"; text: string } | { kind: "done"; id: string; reading: ReceiptReading; by: "AI" | "BUILT_IN" };
const NOTHING = "Tidak ada struk atau bukti pembayaran yang terbaca di gambar ini. Coba lagi lebih dekat dan lebih terang.";
const wait = (time: number) => new Promise((resolve) => setTimeout(resolve, time));
class Refused extends Error {}

async function askGemini(photo: Blob, signal: AbortSignal): Promise<ReceiptReading> {
  const response = await fetch("/api/ai/scan-receipt", { method: "POST", headers: { "content-type": "image/jpeg" }, body: photo, signal });
  const answer: unknown = await response.json().catch(() => null);
  if (!response.ok) throw new Refused((answer as { message?: string } | null)?.message ?? "Pemindai AI tidak menjawab.");
  return ReceiptReading.parse(answer);
}
const empty = (reading: ReceiptReading) => !reading.is_receipt || (reading.total === null && reading.merchant === null);

export function Scanner() {
  useBooks();
  const { books, phase, lastWallet } = useKas();
  const today = useDay();
  const [state, setState] = useState<State>({ kind: "idle" });
  const [picture, setPicture] = useState<string | null>(null);
  const running = useRef<AbortController | null>(null);
  const camera = useRef<HTMLInputElement>(null);
  const files = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLDivElement>(null);
  const scanning = state.kind === "scanning";
  useEffect(() => () => running.current?.abort(), []);
  useEffect(() => () => { if (picture?.startsWith("blob:")) URL.revokeObjectURL(picture); }, [picture]);

  /** Every reading ends one that is still under way. */
  const begin = useCallback((shown: string) => {
    running.current?.abort();
    const stop = new AbortController();
    running.current = stop;
    setPicture(shown);
    setState({ kind: "scanning" });
    return stop;
  }, []);
  const finish = useCallback((stop: AbortController, next: State) => {
    if (stop.signal.aborted) return;
    setState(next);
    // On a phone the answer lies below the photo.
    if (window.matchMedia("(max-width: 1023px)").matches) requestAnimationFrame(() => results.current?.scrollIntoView({ block: "start", behavior: "smooth" }));
  }, []);

  const readPhoto = useCallback(async (file: File) => {
    const stop = begin(URL.createObjectURL(file));
    let photo: Blob;
    try {
      photo = await shrink(file);
    } catch {
      setPicture(null);
      return finish(stop, { kind: "failed", text: "Berkas ini tidak bisa dibuka sebagai gambar. Pakai JPEG, PNG, atau WebP." });
    }
    try {
      const reading = await askGemini(photo, stop.signal);
      finish(stop, empty(reading) ? { kind: "failed", text: NOTHING } : { kind: "done", id: crypto.randomUUID(), reading, by: "AI" });
    } catch (problem) {
      finish(stop, { kind: "failed", text: problem instanceof Refused ? problem.message : navigator.onLine ? "Pemindai AI tidak bisa dihubungi. Ketik saja transaksinya." : "Membaca foto perlu internet. Mengetik tetap jalan." });
    }
  }, [begin, finish]);

  async function readSample(sample: (typeof SAMPLES)[number]) {
    const stop = begin(sample.image);
    try {
      const photo = await shrink(await (await fetch(sample.image, { signal: stop.signal })).blob());
      const reading = await askGemini(photo, AbortSignal.any([stop.signal, AbortSignal.timeout(25_000)]));
      if (empty(reading)) throw new Refused(NOTHING);
      finish(stop, { kind: "done", id: crypto.randomUUID(), reading, by: "AI" });
    } catch {
      // What stands on a sample is known. The beam stays a moment, because it shows that something is read.
      await wait(900);
      finish(stop, { kind: "done", id: crypto.randomUUID(), reading: sample.reading, by: "BUILT_IN" });
    }
  }
  // A screenshot in the clipboard.
  useEffect(() => {
    const paste = (event: ClipboardEvent) => {
      const file = [...(event.clipboardData?.files ?? [])].find((entry) => entry.type.startsWith("image/"));
      if (file) void readPhoto(file);
    };
    window.addEventListener("paste", paste);
    return () => window.removeEventListener("paste", paste);
  }, [readPhoto]);
  const take = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // The same photo again is a new choice too.
    event.target.value = "";
    if (file) void readPhoto(file);
  };

  if (phase === "loading") return <Outline title="Pindai struk" />;
  const fallback = lastWallet ?? books.wallets.find((wallet) => !wallet.archived)?.id ?? null;
  return (
    <>
      <PageTitle title="Pindai struk" text="Struk belanja, bukti QRIS, atau tangkapan layar m-banking. Hasilnya bisa Anda perbaiki sebelum dicatat." />
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-7 lg:grid-cols-[21rem_minmax(0,1fr)] xl:grid-cols-[24rem_minmax(0,1fr)] xl:gap-10">
        <div className="space-y-4">
          <Viewfinder picture={picture} scanning={scanning} done={state.kind === "done"} onFile={(file) => void readPhoto(file)} />
          <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={take} aria-label="Kamera" />
          <input ref={files} type="file" accept="image/*" hidden onChange={take} aria-label="Berkas gambar" />
          {scanning ? <Button size="lg" className="w-full" onClick={() => { running.current?.abort(); setState({ kind: "idle" }); setPicture(null); }}>Batalkan</Button> : (
            <div className="flex gap-2">
              <Button variant="primary" size="lg" className="flex-1 pointer-fine:hidden" onClick={() => camera.current?.click()}><Camera />Ambil foto</Button>
              <Button size="lg" className="flex-1 pointer-fine:border-transparent pointer-fine:bg-indigo-deep pointer-fine:text-white pointer-fine:hover:bg-[#5d60ec]" onClick={() => files.current?.click()}><ImagePlus />Pilih gambar</Button>
            </div>
          )}
          <p className="text-note text-faint">Gambarnya dikecilkan, lalu dibaca Google Gemini. Kami tidak menyimpannya, sedangkan Google memprosesnya menurut kebijakannya sendiri. Tutup nomor rekening kalau tidak ingin ikut terkirim.</p>
        </div>
        <div ref={results} className="min-w-0 scroll-mt-20 space-y-7">
          <div aria-live="polite" className="space-y-4 empty:hidden">
            {scanning ? <p className="text-lg font-semibold">Membaca struk</p> : null}
            {state.kind === "failed" ? <div role="alert" className="rounded-2xl bg-amber/12 px-4 py-3.5 text-body font-medium text-amber-ink"><p className="flex items-start gap-3"><CircleAlert className="mt-0.5 size-5 shrink-0" aria-hidden="true" />{state.text}</p><Button size="sm" className="mt-3 ml-8 text-ink" onClick={startEntry}>Ketik transaksinya</Button></div> : null}
            {state.kind === "done" ? (
              <>
                <p className="flex items-start gap-2 text-note text-muted">{state.by === "AI" ? <Sparkles className="mt-0.5 size-4 shrink-0 text-indigo-ink" aria-hidden="true" /> : null}<span>{state.by === "AI" ? "Dibaca Gemini. AI bisa salah baca, jadi cocokkan dengan struknya." : "Gemini sedang tidak bisa dihubungi, jadi isi contoh ini diambil dari aplikasi."}</span></p>
                <Result key={state.id} reading={state.reading} scan={toScan(state.reading, books.wallets.filter((wallet) => !wallet.archived), new Date(), fallback)} today={today} />
              </>
            ) : null}
          </div>
          <section>
            <h2 className="text-lg font-semibold tracking-[-0.02em]">{state.kind === "done" ? "Coba contoh lain" : "Coba dengan contoh"}</h2>
            <p className="mt-1 text-note text-muted">Toko, nomor, dan nama di dalamnya karangan.</p>
            <ul className="mt-4 grid grid-cols-3 gap-2.5 sm:gap-4">
              {SAMPLES.map((sample) => (
                <li key={sample.id}>
                  <button type="button" disabled={scanning} onClick={() => void readSample(sample)} className="group block w-full space-y-2 text-left disabled:opacity-50">
                    <span className={cn("block overflow-hidden rounded-2xl border border-line-strong outline-offset-2", picture === sample.image && "outline-2 outline-indigo-ink")}><Image src={sample.image} alt="" width={900} height={1200} unoptimized className="aspect-[3/4] w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]" /></span>
                    <span className="block text-note leading-snug font-semibold">{sample.name}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </>
  );
}
