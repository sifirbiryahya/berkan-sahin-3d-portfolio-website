import {
  Anchor,
  Dumbbell,
  FerrisWheel,
  Flower2,
  Trees,
  type LucideIcon,
} from "@/components/ui/icons";
import type { DistrictId } from "@/config/districts";

/** The icon of each district on its label and in the menu. */
export const DISTRICT_ICONS: Record<DistrictId, LucideIcon> = {
  garden: Flower2,
  park: Trees,
  lunapark: FerrisWheel,
  gym: Dumbbell,
  pier: Anchor,
};
