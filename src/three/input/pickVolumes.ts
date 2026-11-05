import type { ClickVolume } from "@/config/navigation";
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
 * The ground point a click means. If the ray meets a house or the fountain before the ground, the
 * click was on that object, so the point where it enters (dropped to the ground) is returned: it
 * lies on the building's footprint, and snapping then moves it to the nearest walkable place, in
 * front of the wall that was clicked. Otherwise the point where the ray meets the ground. Null when
 * the ray hits neither (it looks above the horizon or too far away).
 */
export function pickGroundTarget(
  origin: Vec3,
  direction: Vec3,
  planeY: number,
  maxDistance: number,
  volumes: readonly ClickVolume[],
): GroundPoint | null {
  const ground = intersectGroundPlane(origin, direction, planeY, maxDistance);
  // A volume only counts if the ray enters it before the ground (and within reach).
  const limit = ground === null ? maxDistance : (planeY - origin.y) / direction.y;
  let nearest = Infinity;
  for (const volume of volumes) {
    const distance = enterVolume(origin, direction, volume);
    if (distance !== null && distance < nearest && distance <= limit) nearest = distance;
  }
  if (nearest === Infinity) return ground;
  return { x: origin.x + direction.x * nearest, z: origin.z + direction.z * nearest };
}
