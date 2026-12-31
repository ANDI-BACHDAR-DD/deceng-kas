import { ArrowLeftRight, BookOpen, Briefcase, Bus, CircleEllipsis, Gift, HandHeart, HeartPulse, type LucideIcon, Mountain, Plug, ShoppingBag, UtensilsCrossed, Banknote } from "lucide-react";
import type { Category } from "@/lib/money/types";
import { cn } from "@/lib/utils";

const ICONS: Record<Category, LucideIcon> = { FOOD: UtensilsCrossed, TRANSPORT: Bus, BILLS: Plug, SHOPPING: ShoppingBag, HOBBY: Mountain, RESEARCH: BookOpen, HEALTH: HeartPulse, FAMILY: HandHeart, OTHER: CircleEllipsis, SALARY: Banknote, BUSINESS: Briefcase, GIFT: Gift, OTHER_INCOME: Banknote };

export function CategoryIcon({ category, className }: { category: Category | null; className?: string }) {
  const Icon = category ? ICONS[category] : ArrowLeftRight;
  return <span aria-hidden="true" className={cn("grid size-10 shrink-0 place-items-center rounded-xl bg-raised-2 text-muted", className)}><Icon className="size-[1.125rem]" strokeWidth={1.9} /></span>;
}
