import { BULB_COLORS } from "@/config/lunapark/decor";
import { CABIN_BEAMS, CABIN_BOXES, WHEEL, wheelBulbCounts } from "@/config/lunapark/wheel";
import { FAIR_MODELS } from "@/config/models";
import { GROUND_Y } from "@/config/world";
import { FULL_TURN, type Vec3 } from "@/lib/geometry";

import { instanceMatrix } from "@/three/geometry/instantiate";
import type { ModelSet } from "@/three/models/modelSet";

import { block } from "../parts/style";
import { isBuilt } from "../park/decor";
import type { LunaparkBatches } from "./batches";
import { addFairModel } from "./fairModels";
import { beam, bulb, turnedBox } from "./parts";

const HALF = 1 / 2;
const NO_TURN = { x: 0, y: 0, z: 0 } as const;
/** A moving part's model stands at the origin of its pivot. */
const AT_PIVOT = instanceMatrix({ x: 0, y: 0, z: 0 });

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
 * The ferris wheel's standing parts, in world coordinates: its legs and the deck with its rails (the
 * model), or, without the model, the axle, the four chrome legs with brass collars, a tie beam
 * between the two legs of each side, painted foot plates and a plain deck. The steel parts go to
 * the metal mesh.
 */
export function addWheelStanding(batches: LunaparkBatches, models?: ModelSet): void {
  const { center, hubY, legs, axle, colors, trim } = WHEEL;
  const at = instanceMatrix({ x: center.x, y: GROUND_Y, z: center.z });
  if (addFairModel(batches, models, FAIR_MODELS.wheel.stand, at)) return;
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
  addDeck(batches);
}

/** The wheel's deck without its model: a slab of timber level with the ground and the rails round it. */
function addDeck(batches: LunaparkBatches): void {
  const { center, deck, colors } = WHEEL;
  batches.timber.add(
    block({
      size: { x: deck.halfWidth * 2, y: deck.topM, z: deck.halfDepth * 2 },
      at: { x: center.x, y: GROUND_Y + deck.topM * HALF, z: center.z },
      surface: "timber",
      color: deck.color,
      omit: ["ny"],
    }),
  );
  for (const { from, to } of deck.rails) {
    const point = (end: { x: number; z: number }, y: number): Vec3 => ({
      x: center.x + end.x,
      y: GROUND_Y + y,
      z: center.z + end.z,
    });
    for (const y of [deck.railHeightM, deck.railHeightM * HALF]) {
      batches.metal.add(beam(point(from, y), point(to, y), deck.railM, colors.leg));
    }
    for (const end of [from, to]) {
      batches.metal.add(beam(point(end, 0), point(end, deck.railHeightM), deck.railM, colors.leg));
    }
  }
}

/**
 * The wheel's turning parts, in the hub's frame: the model of its lattice, or, without it and all on
 * the metal mesh, two chrome rims (rim segments) with a brass clamp where each cabin hangs, the steel spokes, the cross beams the cabins
 * hang from, the hub (a painted drum with brass end caps), and (not on the low tier) the cross
 * lattice between the spokes; and its bulbs on the rims, the front spokes and the hub.
 */
export function addWheel(batches: LunaparkBatches, foliageScale: number, models?: ModelSet): void {
  if (!addFairModel(batches.wheel, models, FAIR_MODELS.wheel.frame, AT_PIVOT)) {
    addPlainWheel(batches, foliageScale);
  }
  addWheelBulbs(batches, foliageScale);
}

function addPlainWheel(batches: LunaparkBatches, foliageScale: number): void {
  const { radiusM, rimOffsetZ, rimSegments, rimBeamM, spokeBeamM, crossBeamM, cabinCount, colors } =
    WHEEL;
  const planes = [-rimOffsetZ, rimOffsetZ];
  for (const z of planes) {
    for (let k = 0; k < rimSegments; k += 1) {
      batches.wheel.metal.add(
        beam(
          rimPoint((k * FULL_TURN) / rimSegments, radiusM, z),
          rimPoint(((k + 1) * FULL_TURN) / rimSegments, radiusM, z),
          rimBeamM,
          colors.frame,
        ),
      );
    }
    for (let k = 0; k < cabinCount; k += 1) {
      batches.wheel.metal.add(
        beam(
          { x: 0, y: 0, z },
          rimPoint((k * FULL_TURN) / cabinCount, radiusM, z),
          spokeBeamM,
          colors.frameShade,
        ),
      );
      // The brass clamp on the rim where this spoke and the cabin's cross beam meet it.
      const clamp = rimPoint((k * FULL_TURN) / cabinCount, radiusM, z);
      batches.wheel.metal.add(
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
    batches.wheel.metal.add(
      beam(
        rimPoint(angle, radiusM, -rimOffsetZ),
        rimPoint(angle, radiusM, rimOffsetZ),
        crossBeamM,
        colors.axle,
      ),
    );
  }
  const hubLength = rimOffsetZ * 2 + rimBeamM;
  batches.wheel.metal.add(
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
    batches.wheel.metal.add(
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
          batches.wheel.metal.add(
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
      batches.wheel.bulbs.add(
        bulb(
          rimPoint((i * FULL_TURN) / counts.rimPerSide, bulbs.ringM, side * rimZ),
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
      batches.wheel.bulbs.add(
        bulb(rimPoint(angle, radiusM * t, spokeZ), bulbs.spokeRadiusM, colorOf(k + j)),
      );
    }
  }
  // Round the hub's front cap, and one in its middle.
  for (let i = 0; i < spokeBulbs.hubRing; i += 1) {
    batches.wheel.bulbs.add(
      bulb(
        rimPoint(
          (i * FULL_TURN) / spokeBulbs.hubRing,
          spokeBulbs.hubRingRadiusM,
          spokeBulbs.hubFrontZ,
        ),
        bulbs.spokeRadiusM,
        colorOf(i),
      ),
    );
  }
  batches.wheel.bulbs.add(
    bulb({ x: 0, y: 0, z: spokeBulbs.hubFrontZ }, bulbs.hubRadiusM, BULB_COLORS[0]),
  );
}

/**
 * The cabin: one, hanging from its hook (the origin): the model, or boxes and beams (`CABIN_BOXES`).
 * The tinted parts are white (the instance colour shows through).
 */
export function addCabin(batches: LunaparkBatches, models?: ModelSet): void {
  if (addFairModel(batches.cabin, models, FAIR_MODELS.wheel.cabin, AT_PIVOT)) return;
  for (const box of CABIN_BOXES) {
    batches.cabin.flat.add(turnedBox(box.size, box.at, box.turn ?? NO_TURN, box.color));
  }
  for (const part of CABIN_BEAMS) {
    batches.cabin.flat.add(beam(part.from, part.to, part.size, part.color));
  }
}
