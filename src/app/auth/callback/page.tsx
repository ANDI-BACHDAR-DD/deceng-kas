import type { Metadata } from "next";
import { CallbackLoader } from "@/components/loaders";

export const metadata: Metadata = { title: "Sedang masuk", robots: { index: false }, referrer: "no-referrer" };

export default function Page() {
  return <CallbackLoader />;
}
