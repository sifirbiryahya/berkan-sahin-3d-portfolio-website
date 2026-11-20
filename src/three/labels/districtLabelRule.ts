import type { DistrictId } from "@/config/districts";
import { INTERACTION } from "@/config/interaction";

/**
 * Should a district's label (over its main gate) be shown, given the district the character stands
 * in (`null` on the square)? The label is a signpost to get there, so:
 * - the label of the district the character is in is hidden (it would sit on that district's own
 *   sign);
 * - while the character is inside some district, the other districts' labels show only within
 *   `INTERACTION.labels.insideRangeM` of the camera (scaled by the screen's fit scale, as the other
 *   view limits are), so they do not pile up at the screen's edge;
 * - on the square nothing changes.
 * Pure; no allocation.
 */
export function districtLabelAllowed(
  id: DistrictId,
  characterIn: DistrictId | null,
  cameraDistanceM: number,
  fitScale: number,
): boolean {
  if (characterIn === null) return true;
  if (characterIn === id) return false;
  return cameraDistanceM <= INTERACTION.labels.insideRangeM * fitScale;
}
