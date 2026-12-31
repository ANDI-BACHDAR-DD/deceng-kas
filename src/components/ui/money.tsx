"use client";

import { animate } from "framer-motion";
import { useEffect, useRef } from "react";
import { digits, rupiah } from "@/lib/money/format";
import { cn } from "@/lib/utils";

/** An amount in figures of equal width. `data-money` lets one button blur all of them. */
export function Money({ amount, sign = false, className }: { amount: number; /** Shows a plus as well, for lists in which money comes and goes. */ sign?: boolean; className?: string }) {
  return <span data-money className={cn("font-mono [word-spacing:-0.28em] whitespace-nowrap tabular-nums", className)}>{sign && amount > 0 ? "+" : ""}{rupiah(amount)}</span>;
}

/** The large figure. It runs to a new value and never swings past it, so it shows no amount that isn't on the way. */
export function BigMoney({ amount, className }: { amount: number; className?: string }) {
  const figure = useRef<HTMLSpanElement>(null);
  const shown = useRef(amount);
  useEffect(() => {
    const element = figure.current;
    if (!element || shown.current === amount) return;
    const from = shown.current;
    shown.current = amount;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      element.textContent = digits(Math.abs(amount));
      return;
    }
    const run = animate(from, amount, { duration: 0.55, ease: [0.22, 1, 0.36, 1], onUpdate: (value) => (element.textContent = digits(Math.abs(Math.round(value)))) });
    return () => {
      run.stop();
      element.textContent = digits(Math.abs(amount));
    };
  }, [amount]);
  return (
    <span data-money className={cn("inline-flex items-baseline font-mono font-semibold tracking-[-0.05em] whitespace-nowrap tabular-nums", className)}>
      <span className="mr-[0.18em] text-[0.5em] font-medium tracking-normal text-muted">{amount < 0 ? "-" : ""}Rp</span>
      <span ref={figure} suppressHydrationWarning>{digits(Math.abs(amount))}</span>
    </span>
  );
}
