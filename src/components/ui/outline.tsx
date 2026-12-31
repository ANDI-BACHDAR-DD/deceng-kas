/** What the server draws while the books are read from the device. */
export function Outline({ title }: { title: string }) {
  return (
    <div aria-busy="true" className="pt-4 lg:pt-0">
      <h1 className="sr-only">{title}</h1>
      <p role="status" className="sr-only">Membuka halaman</p>
      <div className="h-16 w-full rounded-3xl bg-raised opacity-60" />
      <div className="mt-6 grid gap-6 lg:grid-cols-[1.55fr_1fr]"><div className="h-[24rem] rounded-3xl bg-raised opacity-45" /><div className="hidden h-[24rem] rounded-3xl bg-raised opacity-45 lg:block" /></div>
    </div>
  );
}
