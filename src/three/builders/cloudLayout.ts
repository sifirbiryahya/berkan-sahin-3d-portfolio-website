import { CLOUDS } from "@/config/sky";
import { degToRad } from "@/lib/geometry";

import { between, mulberry32, spread, type Random } from "@/three/geometry/rng";

/** One lump of a cloud, in the cloud's own frame (x along its width, y up, z front to back). */
export interface CloudPuff {
  x: number;
  y: number;
  z: number;
  radius: number;
}

export interface CloudSpec {
  /** Centre of the cloud's flat bottom, in world space. */
  x: number;
  y: number;
  z: number;
  /** Turn about the vertical axis so the cloud's width runs along the ring. */
  yaw: number;
  width: number;
  puffs: CloudPuff[];
}

export interface CloudLayoutOptions {
  /** Azimuth of the sun in compass degrees (0 = east, 90 = north), where the clouds gather. */
  sunAngleDeg: number;
  seed?: number;
}

const HALF = 1 / 2;
const QUARTER_TURN = Math.PI / 2;
const HALF_TURN_DEG = 180;

/** The lumps of one cloud: biggest in the middle, smaller and lower towards the ends. */
function makePuffs(random: Random, width: number): CloudPuff[] {
  const count = CLOUDS.puffs.min + Math.floor(random() * (CLOUDS.puffs.max - CLOUDS.puffs.min + 1));
  const biggest = CLOUDS.puffRadius * width;
  return Array.from({ length: count }, (_, index) => {
    // Evenly spread along the width, a little shaken.
    const along = count === 1 ? 0 : index / (count - 1) - HALF;
    const edge = Math.abs(along) * 2;
    const share = 1 - (1 - CLOUDS.puffMinShare) * edge * edge;
    const radius = biggest * share * between(random, 1 - CLOUDS.jitter, 1 + CLOUDS.jitter);
    return {
      x: along * width * (1 - CLOUDS.puffRadius) + spread(random, radius * CLOUDS.jitter),
      y: radius * CLOUDS.puffLift,
      z: spread(random, width * CLOUDS.depthShare * HALF),
      radius,
    };
  });
}

/** An angle (compass degrees) for the `index`-th cloud: near the sun first, then over the arc. */
function cloudAngle(
  random: Random,
  index: number,
  sunCount: number,
  sunAngleDeg: number,
  halfWidthDeg: number,
): number {
  const { arc, sunSpreadDeg, sunGapDeg } = CLOUDS;
  if (index < sunCount) {
    // Left or right of the sun, the cloud's own half width clear of it.
    const offset = halfWidthDeg + sunGapDeg + random() * sunSpreadDeg;
    const angle = sunAngleDeg + (random() < HALF ? -offset : offset);
    return Math.min(arc.endDeg, Math.max(arc.startDeg, angle));
  }
  return between(random, arc.startDeg, arc.endDeg);
}

/**
 * Where the clouds stand and what they are made of. Pure and seeded: the same options always give
 * the same sky. Each cloud sits on the ring (compass angle, distance, elevation angle), is turned
 * to face the plaza and is described by its puffs. The first `sunShare` of them gather around the
 * sun's azimuth.
 */
export function cloudLayout(count: number, options: CloudLayoutOptions): CloudSpec[] {
  const random = mulberry32(options.seed ?? CLOUDS.seed);
  const sunCount = Math.round(count * CLOUDS.sunShare);
  return Array.from({ length: Math.max(0, count) }, (_, index) => {
    const radius = between(random, CLOUDS.radius.min, CLOUDS.radius.max);
    const width = between(random, CLOUDS.width.min, CLOUDS.width.max);
    const halfWidthDeg = (Math.atan2(width / 2, radius) * HALF_TURN_DEG) / Math.PI;
    const angle = degToRad(cloudAngle(random, index, sunCount, options.sunAngleDeg, halfWidthDeg));
    const elevation = degToRad(between(random, CLOUDS.elevationDeg.min, CLOUDS.elevationDeg.max));
    return {
      x: Math.cos(angle) * radius,
      y: Math.tan(elevation) * radius,
      z: -Math.sin(angle) * radius,
      // The cloud's x axis is the ring's tangent: perpendicular to the direction from the centre.
      yaw: angle + QUARTER_TURN,
      width,
      puffs: makePuffs(random, width),
    };
  });
}
