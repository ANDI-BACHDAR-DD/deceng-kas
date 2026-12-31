import type { ReactNode } from "react";

export function PageTitle({ title, text, children }: { title: string; text?: string; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4 pt-4 pb-7 lg:pt-2">
      <div className="min-w-0"><h1 className="text-[2rem] leading-[1.05] font-bold tracking-[-0.045em] sm:text-[2.5rem]">{title}</h1>{text ? <p className="mt-2 max-w-[60ch] text-body text-muted">{text}</p> : null}</div>
      {children ? <div className="flex flex-wrap gap-2">{children}</div> : null}
    </div>
  );
}
