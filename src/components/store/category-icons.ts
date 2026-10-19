import { Baby, BookMarked, Cog, GraduationCap, HeartPulse, Trophy, type LucideIcon } from "lucide-react";

export const CATEGORY_ICONS: Record<string, LucideIcon> = {
  "school-textbooks": GraduationCap,
  "competitive-exams": Trophy,
  engineering: Cog,
  medical: HeartPulse,
  children: Baby,
  literature: BookMarked,
};

export function categoryIcon(slug: string): LucideIcon {
  return CATEGORY_ICONS[slug] ?? BookMarked;
}
