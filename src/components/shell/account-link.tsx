"use client";

import { CircleUserRound } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { useSync } from "@/stores/sync";

/** The way to the optional account. The dot is green while two devices keep each other up to date, and amber when they can't. */
export function AccountLink() {
  const { on, state } = useSync();
  const bad = state === "TROUBLE" || state === "WAITING" || state === "WIPED";
  return (
    <Link href="/account" aria-label={on ? (bad ? "Akun, sinkronisasi tertunda" : "Akun, sinkronisasi menyala") : "Akun dan cadangan"} title="Akun dan cadangan" className="relative grid size-10 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-raised-2 hover:text-ink">
      <CircleUserRound className="size-[1.1875rem]" strokeWidth={1.75} aria-hidden="true" />
      {on || state === "WIPED" ? <span aria-hidden="true" className={cn("absolute right-1.5 bottom-1.5 size-2.5 rounded-full border-2 border-canvas", bad ? "bg-amber" : "bg-mint")} /> : null}
    </Link>
  );
}
