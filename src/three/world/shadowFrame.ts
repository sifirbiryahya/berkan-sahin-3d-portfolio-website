import { OPEN_DISTRICTS, boxContains, DISTRICTS, type DistrictId } from "@/config/districts";
import { LIGHTING } from "@/config/lighting";
import { PLAZA_WALK_AREA } from "@/config/navigation";
import { PLAZA } from "@/config/world";

/** Where the static shadow is drawn: over the square, or over one district (docs/adr/0019). */
export type ShadowRegion = "plaza" | DistrictId;

export interface ShadowFrame {
  center: { x: number; z: number };
  /** Half-width of the orthographic shadow frustum. */
  extent: number;
}

/**
 * The region the player stands in: an open district when inside its outline, the square when on
 * its walkable disc, otherwise (on a path between them) the region it was in before, so walking
 * along the promenade never redraws the shadow.
 */
export function shadowRegionAt(
  point: { x: number; z: number },
  previous: ShadowRegion,
): ShadowRegion {
  const district = OPEN_DISTRICTS.find((candidate) => boxContains(candidate.bounds, point));
  if (district) return district.id;
  const { center, radius } = PLAZA_WALK_AREA;
  if (Math.hypot(point.x - center.x, point.z - center.z) <= radius) return "plaza";
  return previous;
}

/** The centre and size of the shadow frustum for a region. */
export function shadowFrameOf(region: ShadowRegion): ShadowFrame {
  const { shadow } = LIGHTING;
  if (region === "plaza")
    return { center: { x: PLAZA.center.x, z: PLAZA.center.z }, extent: shadow.extent };
  const { minX, maxX, minZ, maxZ } = DISTRICTS[region].bounds;
  return {
    center: { x: (minX + maxX) / 2, z: (minZ + maxZ) / 2 },
    extent: Math.hypot(maxX - minX, maxZ - minZ) / 2 + shadow.districtMarginM,
  };
}
