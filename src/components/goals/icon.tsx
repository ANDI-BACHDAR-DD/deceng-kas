import { Car, Heart, House, Laptop, Mountain, Plane, ShieldCheck, Star, type LucideIcon } from "lucide-react";
import type { Goal } from "@/lib/money/types";

const ICONS: Record<Goal["icon"], LucideIcon> = { shield: ShieldCheck, plane: Plane, mountain: Mountain, laptop: Laptop, home: House, car: Car, heart: Heart, star: Star };
export function GoalIcon({ icon, className }: { icon: Goal["icon"]; className?: string }) {
  const Icon = ICONS[icon];
  return <Icon className={className} strokeWidth={1.8} aria-hidden="true" />;
}
