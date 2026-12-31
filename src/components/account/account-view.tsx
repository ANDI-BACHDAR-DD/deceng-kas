"use client";

import { Download, RefreshCw, Upload } from "lucide-react";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { Button } from "@/components/ui/button";
import { Outline } from "@/components/ui/outline";
import { PageTitle } from "@/components/ui/page-title";
import { SwitchField } from "@/components/ui/switch";
import { useBooks, useDay } from "@/hooks/use-books";
import { fromBackup, toBackup } from "@/lib/backup";
import { dayOf, fullDay } from "@/lib/money/days";
import { untouched } from "@/lib/money/start";
import type { Books } from "@/lib/money/types";
import { saveBlob } from "@/lib/save";
import { cloudConfigured } from "@/lib/supabase";
import { countOf, useKas } from "@/stores/kas";
import { useSync } from "@/stores/sync";
import { AuthForm, NewPassword } from "./auth-form";
import { syncText } from "./sync-text";

const title = "text-xl font-semibold tracking-[-0.02em]";

/** The clear yes before anything about somebody's money leaves the device. */
function Consent() {
  const { foreign, state, turnOn } = useSync();
  const say = useKas((store) => store.say);
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  async function start(how: "TOGETHER" | "REPLACE") {
    setBusy(true);
    await turnOn(how);
    setBusy(false);
    say("Sinkronisasi menyala. Masuk dengan akun yang sama di perangkat lain.");
  }
  return (
    <div className="space-y-5">
      <h2 className={title}>{state === "WIPED" ? "Data di akun sudah dihapus" : "Nyalakan sinkronisasi?"}</h2>
      {state === "WIPED" ? <p className="text-body text-muted">Seseorang menghapus catatan dari akun ini lewat perangkat lain. Salinan di perangkat ini masih utuh. Nyalakan lagi kalau ingin mengunggahnya kembali.</p> : null}
      {foreign ? <p className="rounded-2xl bg-amber/12 px-4 py-3 text-body font-medium text-amber-ink">Perangkat ini berisi catatan dari akun lain. Pilih mana yang dipakai.</p> : null}
      <SwitchField label="Saya setuju catatan keuangan ini disimpan di akun" hint="Dompet, transaksi, anggaran, tagihan, target, dan tanggal gajian. Data contoh tidak ikut." checked={agreed} onChange={setAgreed} />
      <div className="grid gap-2">
        {foreign ? <Button variant="primary" size="lg" disabled={!agreed || busy} onClick={() => void start("REPLACE")}>Pakai data akun ini, hapus yang di perangkat</Button> : null}
        <Button variant={foreign ? "secondary" : "primary"} size="lg" disabled={!agreed || busy} onClick={() => void start("TOGETHER")}>{busy ? "Menyamakan catatan" : foreign ? "Gabungkan keduanya" : "Nyalakan"}</Button>
      </div>
    </div>
  );
}

function Running() {
  const sync = useSync();
  const say = useKas((store) => store.say);
  const [erasing, setErasing] = useState(false);
  const [busy, setBusy] = useState(false);
  async function erase() {
    setBusy(true);
    const done = await sync.erase();
    setBusy(false);
    setErasing(false);
    say(done ? "Catatan sudah dihapus dari akun. Salinan di perangkat ini tetap ada." : "Belum terhapus. Periksa internet, lalu coba lagi.", done ? "good" : "bad");
  }
  return (
    <div className="space-y-5">
      <h2 className={title}>Sinkronisasi menyala</h2>
      <p role="status" className="text-body font-medium">{syncText(sync)}</p>
      <Button className="w-full" disabled={sync.state === "RUNNING"} onClick={() => void sync.run()}><RefreshCw className={sync.state === "RUNNING" ? "animate-spin" : undefined} />Samakan sekarang</Button>
      <div className="grid gap-1 border-t pt-4">
        <Button variant="ghost" onClick={() => void sync.turnOff()}>Matikan di perangkat ini</Button>
        {erasing ? (
          <div role="group" aria-label="Hapus data dari akun" className="space-y-3 rounded-2xl border border-line-strong p-4">
            <p className="text-body">Semua perangkat berhenti disamakan, dan salinan di server hilang untuk selamanya. Catatan di setiap perangkat tetap ada.</p>
            <Button variant="danger" className="w-full" disabled={busy} onClick={() => void erase()}>Hapus dari akun</Button>
            <Button variant="ghost" className="w-full" onClick={() => setErasing(false)}>Tidak jadi</Button>
          </div>
        ) : <Button variant="ghost" className="text-coral-ink" onClick={() => setErasing(true)}>Hapus catatan dari akun</Button>}
      </div>
    </div>
  );
}

function Leave() {
  const { email, signOut } = useSync();
  const [clear, setClear] = useState(false);
  return (
    <div className="space-y-4 border-t pt-5">
      <p className="text-note text-muted">Masuk sebagai <b className="font-semibold break-all text-ink">{email}</b></p>
      <SwitchField label="Hapus juga catatan dari perangkat ini" hint="Pilih ini kalau perangkatnya milik orang lain." checked={clear} onChange={setClear} />
      <Button onClick={() => void signOut(clear)}>Keluar</Button>
    </div>
  );
}

/** What somebody can do without any account: take everything along as a file, bring it back, or start over. */
function Device() {
  const { books, space, load, replace, say } = useKas();
  const today = useDay();
  const file = useRef<HTMLInputElement>(null);
  const [found, setFound] = useState<{ made: string; books: Books } | null>(null);
  const [clearing, setClearing] = useState(false);
  const own = space === "own";
  async function read(event: ChangeEvent<HTMLInputElement>) {
    const chosen = event.target.files?.[0];
    event.target.value = "";
    if (!chosen) return;
    const backup = chosen.size > 60_000_000 ? null : fromBackup(await chosen.text());
    if (!backup) return say("Ini bukan cadangan Deceng Kas, atau berkasnya rusak. Catatan Anda tidak berubah.", "bad");
    await load("own");
    // Nothing is lost where nothing is, so there is nothing to ask.
    if (untouched(useKas.getState().books)) await replace(backup.books, "Cadangan sudah dipulihkan.");
    else setFound(backup);
  }
  return (
    <section aria-labelledby="perangkat" className="max-w-[40rem]">
      <h2 id="perangkat" className={title}>Di perangkat ini</h2>
      {own ? <p className="mt-2 text-body text-muted">{untouched(books) ? "Belum ada catatan." : `${countOf(books)} catatan, termasuk ${books.transactions.length} transaksi.`} Unduh cadangan sesekali, karena menghapus data browser juga menghapus catatannya.</p> : <p className="mt-2 text-body text-muted">Yang terbuka sekarang data contoh. Cadangan hanya untuk catatan Anda sendiri.</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        {own ? <Button disabled={untouched(books)} onClick={() => { saveBlob(new Blob([toBackup(books, new Date())], { type: "application/json" }), `deceng-kas-cadangan-${today}.json`); say("Cadangan tersimpan di unduhan. Isinya tidak dienkripsi, jadi simpan di tempat yang aman."); }}><Download />Unduh cadangan</Button> : <Button variant="primary" onClick={() => void load("own")}>Buka catatan saya</Button>}
        <Button onClick={() => file.current?.click()}><Upload />Pulihkan cadangan</Button>
        <input ref={file} type="file" accept="application/json,.json" hidden aria-label="Berkas cadangan" onChange={(event) => void read(event)} />
        {own ? <Button variant="ghost" onClick={() => void load("demo")}>Lihat data contoh</Button> : null}
      </div>
      {found ? (
        <div role="group" aria-label="Pulihkan cadangan" className="mt-4 space-y-3 rounded-2xl border border-amber/60 p-4">
          <p className="text-body">Cadangan dari {fullDay(dayOf(new Date(found.made)))} berisi {found.books.transactions.length} transaksi. Catatan yang sekarang, {books.transactions.length} transaksi, akan diganti.</p>
          <div className="flex flex-wrap gap-2"><Button variant="danger" onClick={() => void replace(found.books, "Cadangan sudah dipulihkan.").then((done) => done && setFound(null))}>Ganti dengan cadangan</Button><Button variant="ghost" onClick={() => setFound(null)}>Tidak jadi</Button></div>
        </div>
      ) : null}
      {own && !untouched(books) ? (
        <div className="mt-6 border-t pt-4">
          {clearing ? <div role="group" aria-label="Hapus semua catatan" className="space-y-3 rounded-2xl border border-line-strong p-4"><p className="text-body">Semua dompet, transaksi, anggaran, tagihan, dan target Anda dihapus dari perangkat ini{useSync.getState().on ? ", dari akun, dan dari perangkat lain yang tersinkron" : ""}. Ini tidak bisa dibatalkan.</p><div className="flex flex-wrap gap-2"><Button variant="danger" onClick={() => void replace(null, "Semua catatan dihapus. Anda mulai dari awal.").then(() => setClearing(false))}>Hapus semuanya</Button><Button variant="ghost" onClick={() => setClearing(false)}>Tidak jadi</Button></div></div>
            : <Button variant="ghost" className="-ml-4 text-coral-ink" onClick={() => setClearing(true)}>Hapus semua catatan</Button>}
        </div>
      ) : null}
    </section>
  );
}

export function AccountView() {
  useBooks();
  const phase = useKas((state) => state.phase);
  const { account, on } = useSync();
  const [choosePassword, setChoosePassword] = useState(false);
  useEffect(() => setChoosePassword(new URLSearchParams(location.search).get("view") === "password"), []);
  if (phase === "loading") return <Outline title="Akun dan cadangan" />;
  const row = "grid gap-1 py-4 sm:grid-cols-[11rem_1fr]";
  return (
    <>
      <PageTitle title="Akun dan cadangan" text="Tanpa akun semua fitur tetap jalan. Akun hanya untuk memakai catatan yang sama di beberapa perangkat." />
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-10 xl:grid-cols-[minmax(0,1fr)_25rem] xl:gap-12">
        <div className="space-y-10 max-xl:order-2">
          <Device />
          <section aria-labelledby="tahu" className="max-w-[40rem]">
            <h2 id="tahu" className={title}>Kalau sinkronisasi dinyalakan</h2>
            <dl className="mt-4 divide-y border-y text-body [&_dd]:text-muted [&_dt]:font-semibold">
              <div className={row}><dt>Yang disimpan</dt><dd>Dompet, transaksi, anggaran, tagihan, target, dan tanggal gajian. Foto struk, rekaman suara, dan data contoh tidak ikut.</dd></div>
              <div className={row}><dt>Siapa yang bisa membaca</dt><dd>Hanya yang masuk dengan akun Anda. Berbeda dari Deceng Brankas, datanya tidak dienkripsi sampai ke perangkat, jadi pengelola situs ini secara teknis bisa membukanya.</dd></div>
              <div className={row}><dt>Bersama pasangan</dt><dd>Masuk dengan akun yang sama di kedua HP. Tagihan yang dibayar berdua hanya tercatat sekali.</dd></div>
              <div className={row}><dt>Tanpa internet</dt><dd>Catat seperti biasa. Perubahannya menyusul begitu tersambung, dan yang paling baru yang dipakai.</dd></div>
            </dl>
            <p className="mt-4 text-note text-faint">Akunnya sama dengan akun Deceng PDF, Deceng Media, dan aplikasi Deceng lainnya.</p>
          </section>
        </div>
        <section aria-label="Akun" className="glass space-y-6 rounded-3xl p-5 sm:p-7">
          {!cloudConfigured ? <div className="space-y-2"><h2 className={title}>Akun belum tersambung</h2><p className="text-body text-muted">Situs ini berjalan tanpa akun. Catatan Anda tetap tersimpan di perangkat, dan cadangannya bisa diunduh.</p></div>
            : account === "loading" ? <p role="status" className="py-10 text-center text-body text-muted">Membuka akun</p>
            : account === "guest" ? <AuthForm />
            : choosePassword ? <NewPassword onDone={() => { setChoosePassword(false); history.replaceState(null, "", "/account"); }} />
            : <>{on ? <Running /> : <Consent />}<Leave /></>}
        </section>
      </div>
    </>
  );
}
