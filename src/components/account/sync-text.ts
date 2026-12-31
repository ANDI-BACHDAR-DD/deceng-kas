import { dayOf, sayDay } from "@/lib/money/days";
import type { useSync } from "@/stores/sync";

/** In one line: whether the other devices know about everything. */
export function syncText({ state, last, rejected }: Pick<ReturnType<typeof useSync.getState>, "state" | "last" | "rejected">): string {
  const at = last ? new Date(last) : null;
  const when = at ? `terakhir ${sayDay(dayOf(at), dayOf(new Date())).toLowerCase()} pukul ${at.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}` : "belum pernah";
  if (state === "RUNNING") return "Menyamakan catatan";
  if (state === "WAITING") return `Menunggu internet, ${when}`;
  if (state === "TROUBLE") return rejected > 0 ? `${rejected} catatan tidak diterima server` : `Belum berhasil, dicoba lagi sendiri, ${when}`;
  if (state === "WIPED") return "Sinkronisasi berhenti";
  return `Tersinkron, ${when}`;
}
