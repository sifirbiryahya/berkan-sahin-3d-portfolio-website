import type { Matrix4 } from "three";

import { PLATFORM_STYLE } from "@/config/lunapark/platform";
import type { Vec3 } from "@/lib/geometry";

import { block } from "../parts/style";
import type { LunaparkBatches } from "./batches";
import { beam } from "./parts";

const HALF = 1 / 2;

export interface PlatformSpec {
  /** Along x, across z, and the height of its floor. */
  lengthM: number;
  widthM: number;
  heightM: number;
  /** The stairs at its +x end: how far they reach and how many steps they have. */
  stairs: { lengthM: number; steps: number };
  /** The long sides that have a handrail: 1 the +z side, -1 the -z side (the ride's side stays open). */
  railSides: readonly (1 | -1)[];
  /** A handrail across the end away from the stairs (there is one unless the ride is boarded there). */
  endRail?: boolean;
}

/**
 * A timber platform on posts with stairs down at its +x end and handrails, in its own frame (its
 * middle at the origin, on the ground), put in the world by `matrix`. The ship's and the roller
 * coaster's riders step onto their rides from one.
 */
export function addPlatform(
  batches: LunaparkBatches,
  matrix: Matrix4,
  { lengthM, widthM, heightM, stairs, railSides, endRail = true }: PlatformSpec,
): void {
  const { colors, floorM, trimM, postM, postEveryM, rail } = PLATFORM_STYLE;
  const halfLength = lengthM * HALF;
  const halfWidth = widthM * HALF;
  batches.timber.add(
    block({
      size: { x: lengthM, y: floorM, z: widthM },
      at: { x: 0, y: heightM - floorM * HALF, z: 0 },
      surface: "timber",
      color: colors.floor,
    }),
    matrix,
  );
  const flatBeam = (from: Vec3, to: Vec3, size: number, color: string) =>
    batches.flat.add(beam(from, to, size, color), matrix);
  const metalBeam = (from: Vec3, to: Vec3, size: number, color: string) =>
    batches.metal.add(beam(from, to, size, color), matrix);
  // A painted band round the floor's edge, and the posts under it with slanted braces between them.
  const bandY = heightM - floorM * HALF;
  const bays = Math.max(1, Math.round(lengthM / postEveryM));
  for (const side of [-1, 1]) {
    const z = side * halfWidth;
    flatBeam({ x: -halfLength, y: bandY, z }, { x: halfLength, y: bandY, z }, trimM, colors.trim);
    for (let i = 0; i <= bays; i += 1) {
      const x = -halfLength + (lengthM * i) / bays;
      flatBeam({ x, y: 0, z }, { x, y: heightM - floorM, z }, postM, colors.post);
      if (i === bays) continue;
      const next = x + lengthM / bays;
      const [low, high] = i % 2 === 0 ? [x, next] : [next, x];
      flatBeam(
        { x: low, y: 0, z },
        { x: high, y: heightM - floorM, z },
        postM * HALF,
        colors.brace,
      );
    }
  }
  // The stairs: treads between two stringers.
  const footX = halfLength + stairs.lengthM;
  const treadM = stairs.lengthM / stairs.steps;
  for (let step = 0; step < stairs.steps; step += 1) {
    batches.timber.add(
      block({
        size: { x: treadM, y: floorM * HALF, z: widthM },
        at: {
          x: footX - (step + HALF) * treadM,
          y: (heightM * (step + 1)) / (stairs.steps + 1),
          z: 0,
        },
        surface: "timber",
        color: colors.floor,
      }),
      matrix,
    );
  }
  for (const side of [-1, 1]) {
    const z = side * halfWidth;
    flatBeam({ x: footX, y: 0, z }, { x: halfLength, y: bandY, z }, trimM, colors.trim);
    // A handrail down both sides of the stairs, on a post at its foot and one at its top.
    const top = { x: halfLength, y: heightM + rail.heightM, z };
    const foot = { x: footX, y: rail.heightM, z };
    metalBeam(foot, top, rail.barM, colors.rail);
    metalBeam({ ...foot, y: 0 }, foot, rail.barM, colors.rail);
    metalBeam({ ...top, y: heightM }, top, rail.barM, colors.rail);
  }
  // The handrail along the open long sides and across the far end.
  const railLine = (from: Vec3, to: Vec3) => {
    for (const y of [rail.heightM, rail.heightM * HALF]) {
      metalBeam({ ...from, y: heightM + y }, { ...to, y: heightM + y }, rail.barM, colors.rail);
    }
    const spans = Math.max(1, Math.round(Math.hypot(to.x - from.x, to.z - from.z) / rail.everyM));
    for (let i = 0; i <= spans; i += 1) {
      const t = i / spans;
      const x = from.x + (to.x - from.x) * t;
      const z = from.z + (to.z - from.z) * t;
      metalBeam({ x, y: heightM, z }, { x, y: heightM + rail.heightM, z }, rail.barM, colors.rail);
    }
  };
  for (const side of railSides) {
    railLine(
      { x: -halfLength, y: 0, z: side * halfWidth },
      { x: halfLength, y: 0, z: side * halfWidth },
    );
  }
  if (!endRail) return;
  railLine({ x: -halfLength, y: 0, z: -halfWidth }, { x: -halfLength, y: 0, z: halfWidth });
}
