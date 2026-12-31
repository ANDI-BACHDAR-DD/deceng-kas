"use client";

import { MotionConfig } from "framer-motion";
import { SquarePen } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { SITE } from "@/lib/site";
import { startEntry } from "@/stores/entry";
import { AccountLink } from "./account-link";
import { InstallButton } from "./install";
import { Dock, SideNav } from "./nav";
import { NoticeBar } from "./notice";
import { Runtime } from "./runtime";
import { HideToggle, ThemeToggle } from "./toggles";

const EntryPanel = dynamic(() => import("@/components/entry/entry-panel").then((module) => module.EntryPanel), { ssr: false });
const link = "font-semibold text-muted underline decoration-line-strong underline-offset-4 hover:text-ink";

const Brand = () => <Link href="/" className="flex min-w-0 items-center gap-2.5 rounded-lg text-[1.0625rem] font-bold tracking-[-0.03em] whitespace-nowrap"><Logo className="size-7 shrink-0" />{SITE.name}</Link>;
const Tools = () => <div className="flex items-center gap-0.5"><HideToggle /><ThemeToggle /><AccountLink /></div>;

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <Runtime />
      <div aria-hidden="true" className="ambient pointer-events-none fixed inset-0 -z-10" />
      <a href="#content" className="sr-only z-[70] rounded-xl bg-ink px-4 py-2 text-canvas focus:not-sr-only focus:fixed focus:top-3 focus:left-3">Langsung ke isi</a>
      <div className="lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
        <aside className="sticky top-0 hidden h-dvh flex-col gap-6 overflow-y-auto border-r px-4 py-5 lg:flex">
          <div className="px-2"><Brand /></div>
          <button type="button" onClick={startEntry} className="flex min-h-11 items-center gap-3 rounded-xl border border-line-strong bg-raised px-3 text-body font-semibold transition-colors hover:bg-raised-2"><SquarePen className="size-[1.125rem] text-indigo-ink" strokeWidth={1.9} aria-hidden="true" />Catat<kbd className="ml-auto font-mono text-xs text-faint">Ctrl K</kbd></button>
          <SideNav />
          <div className="mt-auto grid gap-3"><InstallButton className="justify-self-start" /><Tools /></div>
        </aside>
        <div className="flex min-h-dvh min-w-0 flex-col">
          <header className="sticky top-0 z-30 flex h-15 items-center justify-between gap-2 px-4 backdrop-blur-xl sm:px-6 lg:hidden"><Brand /><Tools /></header>
          <main id="content" className="mx-auto w-full max-w-[74rem] flex-1 px-4 pb-14 sm:px-6 lg:px-9 lg:pt-7">{children}</main>
          <footer className="border-t">
            <div className="mx-auto grid max-w-[74rem] gap-x-12 gap-y-6 px-4 pt-7 pb-32 text-note text-muted sm:px-6 md:grid-cols-[1.5fr_1fr] lg:px-9 lg:pb-9">
              <p className="max-w-[64ch]">Catatan Anda tersimpan di browser perangkat ini, dan hilang kalau data browsernya dihapus. Kalimat yang Anda ketik diurai di perangkat. Yang keluar hanya foto struk yang Anda pindai, yang dibaca Google Gemini dan tidak kami simpan, suara yang Anda dikte, yang diubah menjadi teks oleh layanan browser Anda, dan salinan catatan kalau sinkronisasi dinyalakan. Angka di sini alat bantu, bukan nasihat keuangan.</p>
              <div className="space-y-2.5 md:text-right">
                <p>Dirancang dan dibuat oleh<br /><a className={link} href={SITE.author.url} target="_blank" rel="noreferrer">{SITE.author.name}</a></p>
                <p className="flex flex-wrap gap-x-5 gap-y-1 md:justify-end"><a className={link} href={SITE.author.linkedin} target="_blank" rel="noreferrer">LinkedIn</a><a className={link} href={SITE.repository} target="_blank" rel="noreferrer">Kode sumber</a><Link className={link} href="/account">Akun dan cadangan</Link></p>
                <InstallButton className="lg:hidden" />
              </div>
            </div>
          </footer>
        </div>
      </div>
      <Dock />
      <EntryPanel />
      <NoticeBar />
    </MotionConfig>
  );
}
