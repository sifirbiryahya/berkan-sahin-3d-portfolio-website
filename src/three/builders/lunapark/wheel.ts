import { BULB_COLORS } from "@/config/lunapark/decor";
import { CABIN_BEAMS, CABIN_BOXES, WHEEL } from "@/config/lunapark/wheel";
import { FULL_TURN, type Vec3 } from "@/lib/geometry";
import { GROUND_Y } from "@/config/world";

import { block } from "../parts/style";
import { isBuilt } from "../park/decor";
import type { LunaparkBatches } from "./batches";
import { beam, bulb, turnedBox } from "./parts";

const HALF = 1 / 2;
const NO_TURN = { x: 0, y: 0, z: 0 } as const;

/** The point on the wheel's rim at `angle` (0 is the bottom, positive towards +x), in the hub's frame. */
function rimPoint(angle: number, radius: number, z: number): Vec3 {
  return { x: radius * Math.sin(angle), y: -radius * Math.cos(angle), z };
}

/**
 * The ferris wheel's standing parts, in world coordinates: the axle, the four legs splayed along z
 * (so the camera sees an A on the wheel's face) and the low loading platform in front of the
 * lowest cabin.
 */
export function addWheelStanding(batches: LunaparkBatches): void {
  const { center, hubY, legs, axle, platform, colors } = WHEEL;
  batches.flat.add(
    beam(
      { x: center.x, y: hubY, z: center.z - axle.lengthM * HALF },
      { x: center.x, y: hubY, z: center.z + axle.lengthM * HALF },
      axle.beamM,
      colors.axle,
    ),
  );
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) {
      batches.flat.add(
        beam(
          { x: center.x, y: hubY, z: center.z + end * legs.axleDz },
          {
            x: center.x + side * legs.groundDx,
            y: GROUND_Y,
            z: center.z + end * legs.groundDz,
          },
          legs.beamM,
          colors.leg,
        ),
      );
    }
  }
  const z = center.z + platform.offsetZ;
  batches.timber.add(
    block({
      size: { x: platform.width, y: platform.height, z: platform.depth },
      at: { x: center.x, y: GROUND_Y + platform.height * HALF, z },
      surface: "timber",
      color: platform.color,
      omit: ["ny"],
    }),
  );
  batches.flat.add(
    block({
      size: {
        x: platform.width + platform.trimOverhangM,
        y: platform.trimM,
        z: platform.depth + platform.trimOverhangM,
      },
      at: { x: center.x, y: GROUND_Y + platform.height + platform.trimM * HALF, z },
      surface: null,
      color: platform.trim,
      omit: ["ny"],
    }),
  );
}

/**
 * The wheel's turning parts, in the hub's frame: two rims (rim segments), the spokes, the cross
 * beams the cabins hang from, the hub, and (not on the low tier) the cross lattice between the
 * spokes; and its bulbs on the rims and along the front spokes.
 */
export function addWheel(batches: LunaparkBatches, foliageScale: number): void {
  const { radiusM, rimOffsetZ, rimSegments, rimBeamM, spokeBeamM, crossBeamM, cabinCount, colors } =
    WHEEL;
  const planes = [-rimOffsetZ, rimOffsetZ];
  for (const z of planes) {
    for (let k = 0; k < rimSegments; k += 1) {
      batches.wheel.add(
        beam(
          rimPoint((k * FULL_TURN) / rimSegments, radiusM, z),
          rimPoint(((k + 1) * FULL_TURN) / rimSegments, radiusM, z),
          rimBeamM,
          colors.frame,
        ),
      );
    }
    for (let k = 0; k < cabinCount; k += 1) {
      batches.wheel.add(
        beam(
          { x: 0, y: 0, z },
          rimPoint((k * FULL_TURN) / cabinCount, radiusM, z),
          spokeBeamM,
          colors.frameShade,
        ),
      );
    }
  }
  // The cross beams between the rims: the axles the cabins hang from.
  for (let k = 0; k < cabinCount; k += 1) {
    const angle = (k * FULL_TURN) / cabinCount;
    batches.wheel.add(
      beam(
        rimPoint(angle, radiusM, -rimOffsetZ),
        rimPoint(angle, radiusM, rimOffsetZ),
        crossBeamM,
        colors.axle,
      ),
    );
  }
  batches.wheel.add(
    block({
      size: { x: WHEEL.hubSizeM, y: WHEEL.hubSizeM, z: rimOffsetZ * 2 + rimBeamM },
      at: { x: 0, y: 0, z: 0 },
      surface: null,
      color: colors.hub,
    }),
  );
  // The cross lattice: a ring of chords between the spokes at each of the configured radii.
  if (isBuilt(false, foliageScale)) {
    for (const z of planes) {
      for (const share of WHEEL.latticeRadii) {
        for (let k = 0; k < cabinCount; k += 1) {
          batches.wheel.add(
            beam(
              rimPoint((k * FULL_TURN) / cabinCount, radiusM * share, z),
              rimPoint(((k + 1) * FULL_TURN) / cabinCount, radiusM * share, z),
              WHEEL.latticeBeamM,
              colors.frame,
            ),
          );
        }
      }
    }
  }
  addWheelBulbs(batches);
}

/** Bulbs on the faces of both rims and on the hub; the colours run round the rim in turn. */
function addWheelBulbs(batches: LunaparkBatches): void {
  const { radiusM, rimOffsetZ, rimSegments, rimBeamM, bulbs } = WHEEL;
  const faceZ = rimOffsetZ + rimBeamM * HALF + bulbs.radiusM;
  for (const side of [-1, 1]) {
    const count = Math.round(rimSegments / bulbs.everySegments);
    for (let i = 0; i < count; i += 1) {
      batches.wheelBulbs.add(
        bulb(
          rimPoint((i * FULL_TURN) / count, radiusM, side * faceZ),
          bulbs.radiusM,
          BULB_COLORS[i % BULB_COLORS.length] ?? BULB_COLORS[0],
        ),
      );
    }
  }
  batches.wheelBulbs.add(
    bulb({ x: 0, y: 0, z: faceZ + WHEEL.hubSizeM * HALF }, bulbs.hubRadiusM, BULB_COLORS[0]),
  );
}

/**
 * The cabin: one, hanging from its hook (the origin), as boxes and beams (`CABIN_BOXES`). The tinted
 * parts are white (the instance colour shows through).
 */
export function addCabin(batches: LunaparkBatches): void {
  for (const box of CABIN_BOXES) {
    batches.cabin.add(turnedBox(box.size, box.at, box.turn ?? NO_TURN, box.color));
  }
  for (const part of CABIN_BEAMS) {
    batches.cabin.add(beam(part.from, part.to, part.size, part.color));
  }
}
