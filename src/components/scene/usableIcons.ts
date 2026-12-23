import {
  Armchair,
  ArrowBigUp,
  ArrowDownToLine,
  ArrowUpDown,
  ArrowUpFromLine,
  Balloon,
  BicepsFlexed,
  Bike,
  CarFront,
  ChevronsDown,
  ChevronsUp,
  Dumbbell,
  FerrisWheel,
  Footprints,
  Gamepad2,
  GripHorizontal,
  HandFist,
  Minimize2,
  MoveHorizontal,
  PersonStanding,
  RollerCoaster,
  RotateCw,
  Sailboat,
  Ship,
  Shrink,
  Spline,
  TrendingDown,
  Weight,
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
  // Gym: free weights
  "bench-press": Dumbbell,
  squat: Weight,
  "shoulder-press": ArrowUpFromLine,
  "lateral-raise": MoveHorizontal,
  "dumbbell-curl": HandFist,
  "ez-curl": Spline,
  "pull-up": BicepsFlexed,
  "sit-up": PersonStanding,
  // Gym: machines
  "pec-deck": Shrink,
  "lat-pulldown": ArrowDownToLine,
  "seated-row": Minimize2,
  "leg-press": ChevronsUp,
  "leg-extension": ArrowBigUp,
  "leg-curl": ChevronsDown,
  // Gym: cardio and the sand
  treadmill: Footprints,
  bike: Bike,
  "gym-bench": Armchair,
  // Pier
  boat: Ship,
  "pier-bench": Armchair,
  // Fun fair
  wheel: FerrisWheel,
  carousel: RotateCw,
  ship: Sailboat,
  coaster: RollerCoaster,
  bumper: CarFront,
  balloon: Balloon,
  "lunapark-bench": Armchair,
};

/** Shown for a usable that has no icon of its own (the same as the "Aletler" button's). */
export const FALLBACK_USABLE_ICON: LucideIcon = Gamepad2;

export function usableIcon(usableId: string): LucideIcon {
  return USABLE_ICONS[usableId] ?? FALLBACK_USABLE_ICON;
}
