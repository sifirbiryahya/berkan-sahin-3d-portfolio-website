import {
  Armchair,
  ArrowUpDown,
  BicepsFlexed,
  Dumbbell,
  FerrisWheel,
  Gamepad2,
  GripHorizontal,
  PersonStanding,
  RotateCw,
  Sailboat,
  Ship,
  TrendingDown,
  Wind,
  type LucideIcon,
} from "@/components/ui/icons";

/**
 * The icon of each usable (by id, see `ALL_USABLES`) in the "Aletler" list. A usable without an
 * entry still gets the fallback below, but a test insists that every usable has its own: add the
 * icon here with the usable.
 */
export const USABLE_ICONS: Readonly<Record<string, LucideIcon>> = {
  // Garden
  "garden-bench": Armchair,
  // Park
  swing: Wind,
  slide: TrendingDown,
  "monkey-bars": GripHorizontal,
  seesaw: ArrowUpDown,
  bench: Armchair,
  // Gym
  "pull-up": BicepsFlexed,
  "bench-press": Dumbbell,
  "sit-up": PersonStanding,
  "gym-bench": Armchair,
  // Pier
  boat: Ship,
  "pier-bench": Armchair,
  // Fun fair
  wheel: FerrisWheel,
  carousel: RotateCw,
  ship: Sailboat,
  "lunapark-bench": Armchair,
};

/** Shown for a usable that has no icon of its own (the same as the "Aletler" button's). */
export const FALLBACK_USABLE_ICON: LucideIcon = Gamepad2;

export function usableIcon(usableId: string): LucideIcon {
  return USABLE_ICONS[usableId] ?? FALLBACK_USABLE_ICON;
}
