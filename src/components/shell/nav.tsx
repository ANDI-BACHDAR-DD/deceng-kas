"use client";

import { CircleUserRound, Menu, Plus } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Panel } from "@/components/ui/panel";
import { cn } from "@/lib/utils";
import { startEntry } from "@/stores/entry";
import { PAGES } from "./pages";

/** On a wide screen every page stands at the left. */
export function SideNav() {
  const here = usePathname();
  return (
    <nav aria-label="Halaman" className="grid gap-0.5">
      {PAGES.map(({ href, name, icon: Icon }) => (
        <Link key={href} href={href} aria-current={here === href ? "page" : undefined} className={cn("flex min-h-10 items-center gap-3 rounded-xl px-3 text-body font-medium transition-colors", here === href ? "bg-raised-2 font-semibold text-ink [&_svg]:text-indigo-ink" : "text-muted hover:bg-raised hover:text-ink")}>
          <Icon className="size-[1.125rem] shrink-0" strokeWidth={1.9} aria-hidden="true" />{name}
        </Link>
      ))}
    </nav>
  );
}

const DOCK = ["/", "/budgets", "/subscriptions"] as const;
/** On a phone the pages of every day lie under the thumb, with the way to write something down in the middle. */
export function Dock() {
  const here = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [here]);
  const look = (active: boolean) => cn("flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-2xl text-xs font-semibold whitespace-nowrap transition-colors max-[359px]:text-[0.6875rem]", active ? "bg-raised-2 text-ink [&_svg]:text-indigo-ink" : "text-muted");
  const link = (href: (typeof DOCK)[number]) => {
    const { name, icon: Icon } = PAGES.find((page) => page.href === href)!;
    return <Link key={href} href={href} aria-current={here === href ? "page" : undefined} className={look(here === href)}><Icon className="size-5" strokeWidth={2} aria-hidden="true" />{name}</Link>;
  };
  const rest = PAGES.filter((page) => !(DOCK as readonly string[]).includes(page.href));
  return (
    <>
      <nav aria-label="Halaman" className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] lg:hidden">
        <div className="glass glass-thick pointer-events-auto grid w-full max-w-[28rem] grid-cols-5 items-center gap-0.5 rounded-[1.375rem] p-1.5 shadow-float">
          {link("/")}
          {link("/budgets")}
          <button type="button" onClick={startEntry} aria-label="Catat transaksi" className="mx-auto grid size-12 place-items-center rounded-2xl bg-indigo-deep text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.3),0_0.625rem_1.5rem_-0.5rem_rgb(99_102_241/0.95)] transition-[scale] active:scale-95"><Plus className="size-6" strokeWidth={2.4} aria-hidden="true" /></button>
          {link("/subscriptions")}
          <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" className={look(here !== "/" && !(DOCK as readonly string[]).includes(here))}><Menu className="size-5" strokeWidth={2} aria-hidden="true" />Lainnya</button>
        </div>
      </nav>
      <Panel open={open} onOpenChange={setOpen} title="Halaman lain">
        <ul className="grid grid-cols-2 gap-2.5">
          {[...rest, { href: "/account", name: "Akun & cadangan", icon: CircleUserRound }].map(({ href, name, icon: Icon }) => (
            <li key={href}><Link href={href} aria-current={here === href ? "page" : undefined} onClick={() => setOpen(false)} className={cn("flex h-full min-h-20 flex-col justify-between gap-3 rounded-2xl border bg-raised p-3.5 text-body font-semibold hover:bg-raised-2", here === href && "border-indigo")}><Icon className="size-5 text-indigo-ink" strokeWidth={1.9} aria-hidden="true" />{name}</Link></li>
          ))}
        </ul>
      </Panel>
    </>
  );
}
