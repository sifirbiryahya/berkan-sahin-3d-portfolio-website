import { BULB_COLORS } from "@/config/lunapark/decor";
import { CABIN_BEAMS, CABIN_BOXES, WHEEL, wheelBulbCounts } from "@/config/lunapark/wheel";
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

/** A point `share` of the way along a leg from the axle end to the ground foot. */
function legPoint(from: Vec3, to: Vec3, share: number): Vec3 {
  return {
    x: from.x + (to.x - from.x) * share,
    y: from.y + (to.y - from.y) * share,
    z: from.z + (to.z - from.z) * share,
  };
}

/**
 * The ferris wheel's standing parts, in world coordinates: the axle, the four chrome legs splayed
 * along z (so the camera sees an A on the wheel's face) with brass collars, a tie beam between the
 * two legs of each side and painted foot plates, and the low loading platform in front of the lowest
 * cabin. The steel parts go to the metal mesh.
 */
export function addWheelStanding(batches: LunaparkBatches): void {
  const { center, hubY, legs, axle, platform, colors, trim } = WHEEL;
  batches.metal.add(
    beam(
      { x: center.x, y: hubY, z: center.z - axle.lengthM * HALF },
      { x: center.x, y: hubY, z: center.z + axle.lengthM * HALF },
      axle.beamM,
      colors.axle,
    ),
  );
  for (const side of [-1, 1]) {
    const tops: Vec3[] = [];
    const feet: Vec3[] = [];
    for (const end of [-1, 1]) {
      const top = { x: center.x, y: hubY, z: center.z + end * legs.axleDz };
      const foot = {
        x: center.x + side * legs.groundDx,
        y: GROUND_Y,
        z: center.z + end * legs.groundDz,
      };
      tops.push(top);
      feet.push(foot);
      batches.metal.add(beam(top, foot, legs.beamM, colors.leg));
      for (const share of trim.collarShares) {
        const around =
          trim.collarLengthM / Math.hypot(foot.x - top.x, foot.y - top.y, foot.z - top.z);
        batches.metal.add(
          beam(
            legPoint(top, foot, share),
            legPoint(top, foot, share + around),
            trim.collarM,
            colors.brass,
          ),
        );
      }
      batches.flat.add(
        block({
          size: { x: trim.footM, y: trim.footHeightM, z: trim.footM },
          at: { x: foot.x, y: GROUND_Y + trim.footHeightM * HALF, z: foot.z },
          surface: null,
          color: colors.foot,
          omit: ["ny"],
        }),
      );
    }
    const [topA, topB] = tops;
    const [footA, footB] = feet;
    if (topA && topB && footA && footB) {
      batches.metal.add(
        beam(
          legPoint(topA, footA, trim.tieShare),
          legPoint(topB, footB, trim.tieShare),
          trim.tieBeamM,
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
 * The wheel's turning parts, in the hub's frame, all on the metal mesh: two chrome rims (rim
 * segments) with a brass clamp where each cabin hangs, the steel spokes, the cross beams the cabins
 * hang from, the hub (a painted drum with brass end caps), and (not on the low tier) the cross
 * lattice between the spokes; and its bulbs on the rims, the front spokes and the hub.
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
      // The brass clamp on the rim where this spoke and the cabin's cross beam meet it.
      const clamp = rimPoint((k * FULL_TURN) / cabinCount, radiusM, z);
      batches.wheel.add(
        turnedBox(
          { x: WHEEL.trim.clampM, y: WHEEL.trim.clampM, z: WHEEL.trim.clampM },
          clamp,
          NO_TURN,
          colors.brass,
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
  const hubLength = rimOffsetZ * 2 + rimBeamM;
  batches.wheel.add(
    block({
      size: { x: WHEEL.hubSizeM, y: WHEEL.hubSizeM, z: hubLength },
      at: { x: 0, y: 0, z: 0 },
      surface: null,
      color: colors.hub,
    }),
  );
  // Brass caps on both ends of the hub.
  const capSize = WHEEL.hubSizeM + WHEEL.trim.capOverM;
  for (const side of [-1, 1]) {
    batches.wheel.add(
      block({
        size: { x: capSize, y: capSize, z: WHEEL.trim.capLengthM },
        at: { x: 0, y: 0, z: side * (hubLength * HALF + WHEEL.trim.capLengthM * HALF) },
        surface: null,
        color: colors.brass,
      }),
    );
  }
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
              colors.lattice,
            ),
          );
        }
      }
    }
  }
  addWheelBulbs(batches, foliageScale);
}

/**
 * Bulbs on the faces of both rims, along the front spokes and round the hub's front cap; the
 * colours run round in turn. The counts are `wheelBulbCounts`; every bulb joins the wheel's one
 * bulb mesh.
 */
function addWheelBulbs(batches: LunaparkBatches, foliageScale: number): void {
  const { radiusM, rimOffsetZ, rimBeamM, spokeBeamM, cabinCount, bulbs, spokeBulbs } = WHEEL;
  const counts = wheelBulbCounts(foliageScale);
  const colorOf = (index: number) => BULB_COLORS[index % BULB_COLORS.length] ?? BULB_COLORS[0];
  const rimZ = rimOffsetZ + rimBeamM * HALF + bulbs.radiusM;
  for (const side of [-1, 1]) {
    for (let i = 0; i < counts.rimPerSide; i += 1) {
      batches.wheelBulbs.add(
        bulb(
          rimPoint((i * FULL_TURN) / counts.rimPerSide, radiusM, side * rimZ),
          bulbs.radiusM,
          colorOf(i),
        ),
      );
    }
  }
  // Along each spoke of the front rim (the plane the camera sees), from near the hub out to the rim.
  const spokeZ = rimOffsetZ + spokeBeamM * HALF + bulbs.spokeRadiusM;
  const { fromShare, toShare } = spokeBulbs;
  for (let k = 0; k < cabinCount; k += 1) {
    const angle = (k * FULL_TURN) / cabinCount;
    for (let j = 0; j < counts.perSpoke; j += 1) {
      const t =
        counts.perSpoke === 1
          ? toShare
          : fromShare + ((toShare - fromShare) * j) / (counts.perSpoke - 1);
      batches.wheelBulbs.add(
        bulb(rimPoint(angle, radiusM * t, spokeZ), bulbs.spokeRadiusM, colorOf(k + j)),
      );
    }
  }
  // Round the hub's front cap, and one in its middle.
  const capFrontZ =
    rimOffsetZ * 2 * HALF + rimBeamM * HALF + WHEEL.trim.capLengthM + bulbs.hubRadiusM * HALF;
  for (let i = 0; i < spokeBulbs.hubRing; i += 1) {
    batches.wheelBulbs.add(
      bulb(
        rimPoint((i * FULL_TURN) / spokeBulbs.hubRing, spokeBulbs.hubRingRadiusM, capFrontZ),
        bulbs.spokeRadiusM,
        colorOf(i),
      ),
    );
  }
  batches.wheelBulbs.add(bulb({ x: 0, y: 0, z: capFrontZ }, bulbs.hubRadiusM, BULB_COLORS[0]));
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
