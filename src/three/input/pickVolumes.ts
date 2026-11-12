import type { ClickVolume } from "@/config/navigation";
import type { HouseId } from "@/config/routes";
import type { SquareTarget } from "@/config/squareLife";
import { degToRad, type Vec3 } from "@/lib/geometry";

import type { GroundPoint } from "../navigation/shapes";
import { intersectGroundPlane } from "./groundPick";

/** A ray this close to parallel with an axis is treated as parallel to it. */
const PARALLEL = 1e-9;

/** Distance along the ray to where it enters a house-sized box (null if it misses). */
function enterBox(
  origin: Vec3,
  direction: Vec3,
  volume: ClickVolume & { kind: "box" },
): number | null {
  const { rect, heightM } = volume;
  const yaw = degToRad(rect.yawDeg);
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const dx = origin.x - rect.center.x;
  const dz = origin.z - rect.center.z;
  // Into the box's own frame, like `distanceToRect`.
  const local = {
    ox: dx * cos - dz * sin,
    oz: dx * sin + dz * cos,
    dx: direction.x * cos - direction.z * sin,
    dz: direction.x * sin + direction.z * cos,
  };
  const slabs: readonly (readonly [number, number, number, number])[] = [
    [local.ox, local.dx, -rect.width / 2, rect.width / 2],
    [origin.y, direction.y, 0, heightM],
    [local.oz, local.dz, -rect.depth / 2, rect.depth / 2],
  ];
  let near = 0;
  let far = Infinity;
  for (const [o, d, low, high] of slabs) {
    if (Math.abs(d) < PARALLEL) {
      if (o < low || o > high) return null;
      continue;
    }
    const a = (low - o) / d;
    const b = (high - o) / d;
    near = Math.max(near, Math.min(a, b));
    far = Math.min(far, Math.max(a, b));
  }
  return near <= far ? near : null;
}

/** Distance along the ray to where it enters an upright cylinder (side or top), null if it misses. */
function enterCylinder(
  origin: Vec3,
  direction: Vec3,
  volume: ClickVolume & { kind: "cylinder" },
): number | null {
  const { circle, heightM } = volume;
  const ox = origin.x - circle.center.x;
  const oz = origin.z - circle.center.z;
  let best: number | null = null;

  const a = direction.x * direction.x + direction.z * direction.z;
  if (a > PARALLEL) {
    // Half-b form of the quadratic: t = (-b - sqrt(b^2 - a c)) / a.
    const b = ox * direction.x + oz * direction.z;
    const c = ox * ox + oz * oz - circle.radius * circle.radius;
    const discriminant = b * b - a * c;
    if (discriminant >= 0) {
      const t = (-b - Math.sqrt(discriminant)) / a;
      const y = origin.y + direction.y * t;
      if (t >= 0 && y >= 0 && y <= heightM) best = t;
    }
  }
  if (Math.abs(direction.y) > PARALLEL) {
    const t = (heightM - origin.y) / direction.y;
    const x = ox + direction.x * t;
    const z = oz + direction.z * t;
    if (t >= 0 && x * x + z * z <= circle.radius * circle.radius) {
      best = best === null ? t : Math.min(best, t);
    }
  }
  return best;
}

/** Distance along the ray to where it first enters the volume, or null. */
export function enterVolume(origin: Vec3, direction: Vec3, volume: ClickVolume): number | null {
  return volume.kind === "box"
    ? enterBox(origin, direction, volume)
    : enterCylinder(origin, direction, volume);
}

/**
 * What a click or a hover means: a house (its door is the goal), a seat or an animal of the square
 * (`target`, with the ground point on its camera side), or a point on the ground.
 */
export type PickResult =
  | { kind: "house"; houseId: HouseId }
  | { kind: "target"; target: SquareTarget; point: GroundPoint }
  | { kind: "ground"; point: GroundPoint };

/**
 * Where a ray that entered a cylinder from above (or through its side) lands on the side that
 * faces the camera: the entry point is walked back along the ray's ground track until it leaves
 * the footprint. A click on the top of the fountain then snaps to its near side, not to whichever
 * side happens to be closest to the point under the top.
 */
function towardCamera(
  entry: GroundPoint,
  direction: Vec3,
  volume: ClickVolume & { kind: "cylinder" },
) {
  const length = Math.hypot(direction.x, direction.z);
  if (length < PARALLEL) return entry;
  const { circle } = volume;
  const ox = entry.x - circle.center.x;
  const oz = entry.z - circle.center.z;
  const ux = direction.x / length;
  const uz = direction.z / length;
  const along = ox * ux + oz * uz;
  const discriminant = along * along - (ox * ox + oz * oz - circle.radius * circle.radius);
  if (discriminant < 0) return entry;
  const back = Math.max(0, along + Math.sqrt(discriminant));
  return { x: entry.x - ux * back, z: entry.z - uz * back };
}

/**
 * What a click means. If the ray meets a house or the fountain before the ground, the click was on
 * that object: a house answers with its id (the walk goes to its door, wherever on the building
 * the click was, the roof included), the fountain with the point on its camera-facing side, which
 * snapping then moves to the nearest walkable place. Otherwise the point where the ray meets the
 * ground. Null when the ray hits nothing (it looks above the horizon or too far away).
 */
export function pickTarget(
  origin: Vec3,
  direction: Vec3,
  planeY: number,
  maxDistance: number,
  volumes: readonly ClickVolume[],
): PickResult | null {
  const ground = intersectGroundPlane(origin, direction, planeY, maxDistance);
  // A volume only counts if the ray enters it before the ground (and within reach).
  const limit = ground === null ? maxDistance : (planeY - origin.y) / direction.y;
  let nearest = Infinity;
  let hit: ClickVolume | null = null;
  for (const volume of volumes) {
    const distance = enterVolume(origin, direction, volume);
    if (distance !== null && distance < nearest && distance <= limit) {
      nearest = distance;
      hit = volume;
    }
  }
  if (hit === null) return ground === null ? null : { kind: "ground", point: ground };
  if (hit.kind === "box") return { kind: "house", houseId: hit.houseId };
  const entry = { x: origin.x + direction.x * nearest, z: origin.z + direction.z * nearest };
  const point = towardCamera(entry, direction, hit);
  return hit.target ? { kind: "target", target: hit.target, point } : { kind: "ground", point };
}
