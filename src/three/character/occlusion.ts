import { CHARACTER } from "@/config/character";
import type { OccluderBox } from "@/config/occluders";
import { degToRad, type Vec3 } from "@/lib/geometry";
import { rampShare } from "@/lib/ramp";

/**
 * Is the character behind something (`OCCLUDERS`)? Pure maths on a short list of boxes, not a
 * raycast of the scene: the merged meshes of the fun fair are far too heavy for one every frame.
 */

/** The part of the line of sight that is inside a box, narrowed axis by axis (0 the character, 1 the eye). */
const span = { from: 0, to: 1 };

/** Narrows `span` to the part of `start + t * way` within `min..max`; false when nothing is left. */
function clip(start: number, way: number, min: number, max: number): boolean {
  if (way === 0) return start >= min && start <= max;
  const a = (min - start) / way;
  const b = (max - start) / way;
  span.from = Math.max(span.from, Math.min(a, b));
  span.to = Math.min(span.to, Math.max(a, b));
  return span.from <= span.to;
}

/** Does the straight line from (x, y, z) to `eye` pass through the box? No allocation. */
export function crossesBox(x: number, y: number, z: number, eye: Vec3, box: OccluderBox): boolean {
  const yaw = degToRad(box.yawDeg);
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const dx = x - box.x;
  const dz = z - box.z;
  const wayX = eye.x - x;
  const wayZ = eye.z - z;
  span.from = 0;
  span.to = 1;
  return (
    clip(y, eye.y - y, box.bottomY, box.topY) &&
    clip(dx * cos - dz * sin, wayX * cos - wayZ * sin, -box.width / 2, box.width / 2) &&
    clip(dx * sin + dz * cos, wayX * sin + wayZ * cos, -box.depth / 2, box.depth / 2)
  );
}

function crossesAny(
  x: number,
  y: number,
  z: number,
  eye: Vec3,
  boxes: readonly OccluderBox[],
): boolean {
  for (const box of boxes) if (crossesBox(x, y, z, eye, box)) return true;
  return false;
}

/**
 * Is most of the character, standing at `feet`, hidden from `eye`? `CHARACTER.beacon.hidden.lookAt`
 * lists the heights looked at (shares of `heightM`); it is hidden when all of them, or all but one, are.
 */
export function isHidden(
  feet: Vec3,
  heightM: number,
  eye: Vec3,
  boxes: readonly OccluderBox[],
): boolean {
  let seen = 0;
  for (const share of CHARACTER.beacon.hidden.lookAt) {
    if (!crossesAny(feet.x, feet.y + heightM * share, feet.z, eye, boxes)) seen += 1;
    if (seen > 1) return false;
  }
  return true;
}

/** The mark of a hidden character comes and goes evenly over `CHARACTER.beacon.hidden.fadeS`. */
export function hiddenShareStep(share: number, hidden: boolean, deltaS: number): number {
  return rampShare(share, hidden, deltaS, CHARACTER.beacon.hidden.fadeS);
}
