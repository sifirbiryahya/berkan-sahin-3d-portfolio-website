import { PALETTE } from "../palette";
import { HALF, vec, type BeamPart, type BoxPart } from "./parts";

/**
 * The swinging ship, "gondol": a pirate ship with three sails hung from two steel A-frames that
 * swings to and fro like a pendulum. The ship is a Sketchfab model (stage 18, docs/adr/0024,
 * `FAIR_MODELS.ship`); the A-frames, the arms, the benches with their lap bars and the stairs up to
 * its deck are drawn here in every case, and a hull of boxes (stage 12F) when the model did not
 * load. It lies along x, so the camera sees its side
 * swing. World coordinates, metres, sRGB hex colours. The swing angle is the turn about the axle
 * (z): positive swings the hull towards +x.
 */

export const SHIP = {
  center: { x: -57.8, z: 99.6 },
  /** Height of the axle over the ground. */
  apexY: 10.3,
  /** From the axle to the hull's keel (the pendulum's length). */
  armM: 9.5,
  gravityMps2: 9.81,
  /** The two A-frames stand at the ends of the axle (z) and splay along x. */
  frames: {
    dz: 2.75,
    groundDx: 4.4,
    beamM: 0.36,
    crossY: 5.2,
    axleBeamM: 0.3,
    axleOverM: 0.4,
    solidRadiusM: 0.4,
    /** The legs are steel; the cross brace is painted navy; brass collars hold the legs at the axle. */
    color: PALETTE.warmSteel,
    braceColor: PALETTE.navy,
    axleColor: PALETTE.gunmetal,
    collar: { color: PALETTE.brass, sizeM: 0.62, lengthM: 0.5 },
  },
  hull: {
    lengthM: 11.2,
    widthM: 3.6,
    keelLengthM: 7,
    /** The deck the riders sit on is this high over the keel. */
    keelM: 2.2,
    wallHeightM: 0.6,
    wallM: 0.22,
    /** The raised ends: how long they are, and how steeply they rise (degrees). */
    endLengthM: 2.2,
    endRiseDeg: 20,
    colors: {
      keel: PALETTE.walnut,
      wall: PALETTE.oxblood,
      trim: PALETTE.brass,
      deck: PALETTE.leather,
    },
  },
  /** Arms from the axle down to the hull, a V on each side of it, with a string of bulbs down each. */
  arms: {
    dz: 0.62,
    footDx: 2.6,
    beamM: 0.24,
    color: PALETTE.warmSteel,
    /** The brass hub each V hangs from, round the axle. */
    hub: { sizeM: 0.7, lengthM: 0.4, color: PALETTE.brass },
  },
  /** Riders sit on benches between the sails, facing south (the camera): the middle of each bench along x. */
  benches: { xs: [-1.65, 0.45, 1.6], seatM: 0.45, depthM: 0.5, lengthM: 1, z: 0.75 },
  /** Index of the bench next to the boarding platform. */
  boardingBench: 1,
  /** The bar in front of each bench. */
  bar: { beamM: 0.07, height: 0.62, z: 1.15 },
  colors: { bench: PALETTE.leather, bar: PALETTE.warmChrome },
  /** A figurehead at the bow is decoration: a neck, a head and a crest on top of it. */
  figurehead: {
    radiusM: 0.5,
    heightM: 1.2,
    segments: 5,
    color: PALETTE.brass,
    head: { sizeM: 0.8, color: PALETTE.brass },
    crest: { lengthM: 0.9, heightM: 0.35, thicknessM: 0.14, color: PALETTE.scarlet },
  },
  /**
   * The mast behind the benches and its two pennants (they fly towards the stern), and the bulbs
   * down its arms (everything in the ship's own frame, so they swing with it).
   */
  decor: {
    mast: {
      z: -0.9,
      heightM: 6.2,
      sizeM: 0.2,
      color: PALETTE.walnut,
      capM: 0.34,
      capColor: PALETTE.brass,
    },
    pennants: [
      { fromTopM: 0.3, lengthM: 1.7, heightM: 0.6, thicknessM: 0.05, color: PALETTE.scarlet },
      { fromTopM: 1.25, lengthM: 1.3, heightM: 0.5, thicknessM: 0.05, color: PALETTE.brass },
    ],
    /** Down each arm: how many, and the share of the arm they leave free at both ends. */
    bulbs: { perArm: 9, radiusM: 0.1, fromShare: 0.08, toShare: 0.94, offM: 0.18 },
  },
  /**
   * The timber platform beside the ship's deck at rest and the stairs up to it (from the east, the
   * side of the main path), relative to the ship's middle: the platform's box, its height and where
   * the stairs end.
   */
  platform: {
    minX: -1,
    maxX: 2.1,
    minZ: 3.1,
    maxZ: 4.3,
    height: 2.9,
    stairs: { lengthM: 3.8, steps: 14 },
    /** Where the visitor stands before the first step, past the stairs' foot. */
    standOffM: 1.1,
  },
  /** The hull's footprint at rest for walkers (it hangs over the ground). */
  solid: { halfWidth: 5.7, halfDepth: 2.3 },
  motion: {
    maxAmplitudeDeg: 50,
    /** Seconds from rest to the full swing while someone rides. */
    buildUpS: 15,
    /** The amplitude falls by this share per second when stopping (e-folding rate). */
    decayPerS: 0.33,
    /** Below this amplitude (degrees) the swing is over and the ship rests. */
    restBelowDeg: 0.5,
  },
} as const;

/** The hull's raised ends rise at this angle (radians), and the keel's top is this high in the pivot's frame. */
const END_RISE_RAD = (SHIP.hull.endRiseDeg * Math.PI) / 180;
const KEEL_TOP_Y = -SHIP.armM + SHIP.hull.keelM;

/** The x of the bench in `slot` along the hull. */
export function benchXOf(slot: number): number {
  return SHIP.benches.xs[slot] ?? 0;
}

/**
 * The ship as boxes (in the frame of its pivot, the axle: the keel is `armM` below it): a keel
 * block and raised ends, the two side walls along it and a figurehead at the bow (drawn when the
 * ship's model did not load).
 */
function shipBoxes(): BoxPart[] {
  const { hull } = SHIP;
  const innerWidth = hull.widthM - hull.wallM * 2;
  const keelY = -SHIP.armM + hull.keelM * HALF;
  const boxes: BoxPart[] = [
    {
      size: vec(hull.keelLengthM, hull.keelM, innerWidth),
      at: vec(0, keelY, 0),
      color: hull.colors.deck,
    },
  ];
  const endReach = hull.endLengthM * HALF * Math.cos(END_RISE_RAD);
  const endLift = hull.endLengthM * HALF * Math.sin(END_RISE_RAD);
  const wallY = KEEL_TOP_Y + hull.wallHeightM * HALF;
  for (const end of [-1, 1]) {
    // The raised ends: the keel plank and the side walls tilt up towards the bow and the stern.
    boxes.push({
      size: vec(hull.endLengthM, hull.keelM, innerWidth),
      at: vec(end * (hull.keelLengthM * HALF + endReach), keelY + endLift, 0),
      turn: vec(0, 0, end * END_RISE_RAD),
      color: hull.colors.deck,
    });
    for (const side of [-1, 1]) {
      boxes.push({
        size: vec(hull.endLengthM, hull.wallHeightM, hull.wallM),
        at: vec(
          end * (hull.keelLengthM * HALF + endReach),
          wallY + endLift,
          side * (hull.widthM * HALF - hull.wallM * HALF),
        ),
        turn: vec(0, 0, end * END_RISE_RAD),
        color: hull.colors.wall,
      });
    }
  }
  for (const side of [-1, 1]) {
    boxes.push({
      size: vec(hull.keelLengthM, hull.wallHeightM, hull.wallM),
      at: vec(0, wallY, side * (hull.widthM * HALF - hull.wallM * HALF)),
      color: hull.colors.wall,
    });
    boxes.push({
      size: vec(hull.keelLengthM, hull.wallM * HALF, hull.wallM * 1.4),
      at: vec(0, KEEL_TOP_Y + hull.wallHeightM, side * (hull.widthM * HALF - hull.wallM * HALF)),
      color: hull.colors.trim,
      metal: true,
    });
  }
  boxes.push({
    size: vec(SHIP.figurehead.radiusM, SHIP.figurehead.heightM, SHIP.figurehead.radiusM),
    at: vec(
      hull.keelLengthM * HALF + hull.endLengthM * Math.cos(END_RISE_RAD) + SHIP.figurehead.radiusM,
      KEEL_TOP_Y + hull.endLengthM * Math.sin(END_RISE_RAD) + SHIP.figurehead.heightM * HALF,
      0,
    ),
    color: SHIP.figurehead.color,
    metal: true,
  });
  const { head, crest } = SHIP.figurehead;
  const bowX =
    hull.keelLengthM * HALF + hull.endLengthM * Math.cos(END_RISE_RAD) + SHIP.figurehead.radiusM;
  const headY =
    KEEL_TOP_Y +
    hull.endLengthM * Math.sin(END_RISE_RAD) +
    SHIP.figurehead.heightM +
    head.sizeM * HALF;
  boxes.push(
    {
      size: vec(head.sizeM, head.sizeM, head.sizeM),
      at: vec(bowX, headY, 0),
      color: head.color,
      metal: true,
    },
    {
      size: vec(crest.lengthM, crest.heightM, crest.thicknessM),
      at: vec(bowX - head.sizeM * 0.1, headY + head.sizeM * HALF + crest.heightM * HALF, 0),
      color: crest.color,
    },
  );
  // The mast, a cap on its top and the pennants.
  const { mast, pennants } = SHIP.decor;
  const mastTop = KEEL_TOP_Y + mast.heightM;
  boxes.push(
    {
      size: vec(mast.sizeM, mast.heightM, mast.sizeM),
      at: vec(0, KEEL_TOP_Y + mast.heightM * HALF, mast.z),
      color: mast.color,
    },
    {
      size: vec(mast.capM, mast.capM, mast.capM),
      at: vec(0, mastTop + mast.capM * HALF, mast.z),
      color: mast.capColor,
      metal: true,
    },
  );
  for (const pennant of pennants) {
    boxes.push({
      size: vec(pennant.lengthM, pennant.heightM, pennant.thicknessM),
      at: vec(
        -(mast.sizeM * HALF + pennant.lengthM * HALF),
        mastTop - pennant.fromTopM - pennant.heightM * HALF,
        mast.z,
      ),
      color: pennant.color,
    });
  }
  return boxes;
}

/** The riders' benches in the ship's pivot frame: a seat with a back and a lap bar for each slot. */
function shipBenchBoxes(): BoxPart[] {
  const { benches, bar, colors } = SHIP;
  const boxes: BoxPart[] = [];
  for (let slot = 0; slot < benches.xs.length; slot += 1) {
    const x = benchXOf(slot);
    const seatTop = KEEL_TOP_Y + benches.seatM;
    boxes.push(
      {
        size: vec(benches.lengthM, benches.seatM, benches.depthM * 0.7),
        at: vec(x, KEEL_TOP_Y + benches.seatM * HALF, benches.z - benches.depthM * 0.1),
        color: colors.bench,
      },
      {
        size: vec(benches.lengthM, benches.seatM * 0.2, benches.depthM),
        at: vec(x, seatTop - benches.seatM * 0.1, benches.z),
        color: colors.bench,
      },
      {
        size: vec(benches.lengthM, benches.seatM, benches.depthM * 0.2),
        at: vec(x, seatTop + benches.seatM * HALF, benches.z - benches.depthM * HALF),
        color: colors.bench,
      },
      {
        size: vec(benches.lengthM, bar.beamM, bar.beamM),
        at: vec(x, seatTop + bar.height, bar.z),
        color: colors.bar,
        metal: true,
      },
    );
  }
  return boxes;
}

/** The ship's beams in its pivot frame: the arms (a V on each side of the hull) and the lap bars' posts. */
function shipBeams(): BeamPart[] {
  const { arms, hull, benches, bar } = SHIP;
  const beams: BeamPart[] = [];
  const armSide = hull.widthM * HALF + arms.dz;
  for (const side of [-1, 1]) {
    for (const lean of [-1, 1]) {
      beams.push({
        from: vec(lean * arms.footDx, KEEL_TOP_Y + hull.wallHeightM, side * armSide),
        to: vec(0, 0, side * armSide),
        size: arms.beamM,
        color: arms.color,
        metal: true,
      });
    }
  }
  for (let slot = 0; slot < benches.xs.length; slot += 1) {
    const x = benchXOf(slot);
    for (const end of [-1, 1]) {
      beams.push({
        from: vec(x + end * benches.lengthM * HALF, KEEL_TOP_Y + benches.seatM, bar.z),
        to: vec(x + end * benches.lengthM * HALF, KEEL_TOP_Y + benches.seatM + bar.height, bar.z),
        size: bar.beamM,
        color: SHIP.colors.bar,
        metal: true,
      });
    }
  }
  return beams;
}

export const SHIP_BOXES: readonly BoxPart[] = shipBoxes();
export const SHIP_BENCH_BOXES: readonly BoxPart[] = shipBenchBoxes();
export const SHIP_BEAMS: readonly BeamPart[] = shipBeams();

/**
 * The A-frames and the axle, standing, in world coordinates: per frame two legs from the axle down
 * to the ground and a cross brace between them at `crossY`; the axle joins the two frames.
 */
function shipStandingBeams(): BeamPart[] {
  const { center, apexY, frames } = SHIP;
  const beams: BeamPart[] = [];
  const braceDx = frames.groundDx * (1 - frames.crossY / apexY);
  for (const end of [-1, 1]) {
    const z = center.z + end * frames.dz;
    for (const side of [-1, 1]) {
      beams.push({
        from: vec(center.x, apexY, z),
        to: vec(center.x + side * frames.groundDx, 0, z),
        size: frames.beamM,
        color: frames.color,
        metal: true,
      });
    }
    beams.push({
      from: vec(center.x - braceDx, frames.crossY, z),
      to: vec(center.x + braceDx, frames.crossY, z),
      size: frames.beamM * HALF,
      color: frames.braceColor,
    });
    // A brass collar where the two legs of the frame meet at the axle.
    beams.push({
      from: vec(center.x, apexY - frames.collar.lengthM * HALF, z),
      to: vec(center.x, apexY + frames.collar.lengthM * HALF, z),
      size: frames.collar.sizeM,
      color: frames.collar.color,
      metal: true,
    });
  }
  beams.push({
    from: vec(center.x, apexY, center.z - frames.dz - frames.axleOverM),
    to: vec(center.x, apexY, center.z + frames.dz + frames.axleOverM),
    size: frames.axleBeamM,
    color: frames.axleColor,
    metal: true,
  });
  return beams;
}

export const SHIP_STANDING_BEAMS: readonly BeamPart[] = shipStandingBeams();

/** Where the bulbs on the arms are, in the ship's frame: down the outer side of each arm, evenly spaced. */
export function shipBulbSpots(): { x: number; y: number; z: number }[] {
  const { arms, hull, decor } = SHIP;
  const { perArm, fromShare, toShare, offM } = decor.bulbs;
  const footY = KEEL_TOP_Y + hull.wallHeightM;
  const z = hull.widthM * HALF + arms.dz + offM;
  const spots: { x: number; y: number; z: number }[] = [];
  for (const side of [-1, 1]) {
    for (const lean of [-1, 1]) {
      for (let i = 0; i < perArm; i += 1) {
        const t = fromShare + ((toShare - fromShare) * i) / (perArm - 1);
        spots.push({ x: lean * arms.footDx * t, y: footY * t, z: side * z });
      }
    }
  }
  return spots;
}

/** The ship's platform in the world, the stairs' foot and the point the visitor boards from. */
export const SHIP_PLATFORM = {
  minX: SHIP.center.x + SHIP.platform.minX,
  maxX: SHIP.center.x + SHIP.platform.maxX,
  z: SHIP.center.z + (SHIP.platform.minZ + SHIP.platform.maxZ) * HALF,
  depthM: SHIP.platform.maxZ - SHIP.platform.minZ,
  stairsFootX: SHIP.center.x + SHIP.platform.maxX + SHIP.platform.stairs.lengthM,
} as const;
