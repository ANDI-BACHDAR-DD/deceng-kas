"use client";

import { motion } from "framer-motion";
import { cn, SPRING } from "@/lib/utils";

export type Tone = "mint" | "amber" | "coral" | "indigo" | "cyan";
const FILL: Record<Tone, string> = { mint: "bg-mint", amber: "bg-amber", coral: "bg-coral", indigo: "bg-indigo", cyan: "bg-cyan" };

/** A pill that fills up. The numbers stand next to it, so it is only a picture for a screen reader. */
export function Meter({ share, tone, className, label }: { /** 0 to 1, and more when a limit was passed. */ share: number; tone: Tone; className?: string; label: string }) {
  const width = `${Math.min(100, Math.max(share > 0 ? 3 : 0, share * 100))}%`;
  return (
    <div role="img" aria-label={label} className={cn("h-2.5 overflow-hidden rounded-full bg-raised-2", className)}>
      <motion.div initial={false} animate={{ width }} transition={SPRING} className={cn("h-full rounded-full transition-colors duration-300", FILL[tone])} />
    </div>
  );
}
