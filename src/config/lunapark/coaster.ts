import { DISTRICT_MODELS } from "../models";

/**
 * The standing roller coaster of the fun fair's background (stage 15E'): a closed steel track on
 * the east side, built from the Coaster Kit's pieces (`DISTRICT_MODELS.lunaparkCoaster`, baked at
 * twice the kit's size: a tile is 8 m long, the rails are 1.4 m apart). It has no train and nobody
 * rides it: the layout is plain data, so the ridable stage (12G) can walk the same pieces and put a
 * train on them. World coordinates, metres, degrees; heading 180 looks north (-z), 90 east, 0 south.
 *
 * Every kit piece starts at its own origin heading +z and ends `forwardM` ahead and `rightM` to its
 * right (a corner turns a quarter circle to the right, about its end), `riseM` higher. A piece may
 * be laid `reversed` (turned about, placed at its far end), so the same ramp climbs and descends.
 */

/**
 * The plain gunmetal beams that stand in for the track and its supports when the Coaster Kit models
 * did not load: a square beam of the rail's width (`trackM`) under each piece, one of `supportM` under
 * each support.
 */
export const COASTER_STAND_IN = { trackM: 0.8, supportM: 0.6, color: "#3a4047" } as const;

export type CoasterPieceKind = "straight" | "corner" | "ramp" | "bump";

export interface CoasterPieceSpec {
  /** The baked model of the piece. */
  model: string;
  /** How far the track advances along the piece's own heading, and how far to its right (metres). */
  forwardM: number;
  rightM: number;
  /** How much higher the track ends than it starts (metres; a reversed piece goes down by it). */
  riseM: number;
  /** Degrees the heading turns to the right (clockwise seen from above). */
  turnDeg: number;
}

const TILE_M = 8;
const CORNER_RADIUS_M = 4;
const RAMP_RISE_M = 2;
const QUARTER_TURN_DEG = 90;

export const COASTER_PIECES: Record<CoasterPieceKind, CoasterPieceSpec> = {
  straight: {
    model: DISTRICT_MODELS.lunaparkCoaster.straight,
    forwardM: TILE_M,
    rightM: 0,
    riseM: 0,
    turnDeg: 0,
  },
  corner: {
    model: DISTRICT_MODELS.lunaparkCoaster.corner,
    forwardM: CORNER_RADIUS_M,
    rightM: CORNER_RADIUS_M,
    riseM: 0,
    turnDeg: QUARTER_TURN_DEG,
  },
  ramp: {
    model: DISTRICT_MODELS.lunaparkCoaster.ramp,
    forwardM: TILE_M,
    rightM: 0,
    riseM: RAMP_RISE_M,
    turnDeg: 0,
  },
  bump: {
    model: DISTRICT_MODELS.lunaparkCoaster.bump,
    forwardM: TILE_M,
    rightM: 0,
    riseM: 0,
    turnDeg: 0,
  },
};

export interface CoasterStep {
  kind: CoasterPieceKind;
  /** Laid the other way round: the track goes down by the piece's rise instead of up. */
  reversed?: boolean;
}

export interface CoasterLayout {
  /** Where the first piece starts, the height of the track's underside there and its heading. */
  start: { x: number; z: number; y: number; headingDeg: number };
  steps: readonly CoasterStep[];
  support: { bakedHeightM: number; widthScale: number; sinkIntoTrackM: number; solidM: number };
}

/**
 * The track, clockwise seen from above: north along the west line up a ramp and over a bump, round the
 * north end, south along the east line over a bump and back down the ramp, round the south end to
 * the start. Two tiles per run and four corners (the budget of the fun fair's triangles: a tile is
 * about 600).
 */
export const COASTER_LAYOUT: CoasterLayout = {
  start: { x: -20, z: 110, y: 3, headingDeg: 180 },
  steps: [
    { kind: "ramp" },
    { kind: "bump" },
    { kind: "corner" },
    { kind: "corner" },
    { kind: "bump" },
    { kind: "ramp", reversed: true },
    { kind: "corner" },
    { kind: "corner" },
  ],
  /** A support stands under the track at every piece's start and at the middle of every corner. */
  support: {
    /** The kit's support is this tall as baked; the builder stretches it to the track's height. */
    bakedHeightM: 2,
    /** The kit's support is 0.96 m across: it is drawn this much slimmer (x and z) than baked, as a steel column. */
    widthScale: 0.6,
    /** Its top reaches this far into the track (over its underside), so the two overlap and no gap shows. */
    sinkIntoTrackM: 0.1,
    /** Solid for walkers within this radius. */
    solidM: 0.55,
  },
};

export interface CoasterPlacement {
  kind: CoasterPieceKind;
  model: string;
  /** The model's origin in the world, and its heading (degrees; the model's +z looks along it). */
  x: number;
  y: number;
  z: number;
  yawDeg: number;
  /** The track's heading at the start of the step (not turned by a reversed piece). */
  headingDeg: number;
  /** Where the step starts and ends along the track (in walking order, whatever the piece's own way), and the track's underside there. */
  from: { x: number; z: number; y: number };
  to: { x: number; z: number; y: number };
}

export interface CoasterSupport {
  id: string;
  x: number;
  z: number;
  /** The height of the track's underside over the ground where the support stands. */
  trackY: number;
}

export interface CoasterWalk {
  placements: CoasterPlacement[];
  supports: CoasterSupport[];
  /** The pose after the last piece: it equals the start when the track is closed. */
  end: { x: number; z: number; y: number; headingDeg: number };
}

/** Unit vector (x, z) a heading looks along, and the one to its right. */
function headingVector(headingDeg: number): { x: number; z: number } {
  const rad = (headingDeg * Math.PI) / 180;
  return { x: Math.sin(rad), z: Math.cos(rad) };
}

function rightVector(headingDeg: number): { x: number; z: number } {
  const rad = (headingDeg * Math.PI) / 180;
  return { x: -Math.cos(rad), z: Math.sin(rad) };
}

/** Walks the pieces from the start and returns where each one stands, its supports and the end pose. */
export function walkCoaster(layout: CoasterLayout = COASTER_LAYOUT): CoasterWalk {
  let { x, z, y, headingDeg } = layout.start;
  const placements: CoasterPlacement[] = [];
  const supports: CoasterSupport[] = [];
  const addSupport = (id: string, sx: number, sz: number, trackY: number) =>
    supports.push({ id, x: sx, z: sz, trackY });
  layout.steps.forEach((step, index) => {
    const spec = COASTER_PIECES[step.kind];
    const ahead = headingVector(headingDeg);
    const right = rightVector(headingDeg);
    const endX = x + ahead.x * spec.forwardM + right.x * spec.rightM;
    const endZ = z + ahead.z * spec.forwardM + right.z * spec.rightM;
    const endY = y + (step.reversed ? -spec.riseM : spec.riseM);
    // A reversed piece is turned about and put at its far end (its own forward is our backward).
    placements.push({
      kind: step.kind,
      model: spec.model,
      x: step.reversed ? endX : x,
      y: step.reversed ? endY : y,
      z: step.reversed ? endZ : z,
      yawDeg: step.reversed ? headingDeg + 2 * QUARTER_TURN_DEG : headingDeg,
      headingDeg,
      from: { x, z, y },
      to: { x: endX, z: endZ, y: endY },
    });
    addSupport(`s${index}`, x, z, y);
    if (spec.turnDeg !== 0) {
      // The middle of the arc: its start moved a quarter of the way to the end along each axis' sine and cosine.
      const half = (spec.turnDeg / 2) * (Math.PI / 180);
      const radius = spec.forwardM;
      const midAhead = Math.sin(half) * radius;
      const midRight = (1 - Math.cos(half)) * radius;
      addSupport(
        `m${index}`,
        x + ahead.x * midAhead + right.x * midRight,
        z + ahead.z * midAhead + right.z * midRight,
        y,
      );
    }
    x = endX;
    z = endZ;
    y = endY;
    headingDeg -= spec.turnDeg;
  });
  return { placements, supports, end: { x, z, y, headingDeg } };
}

export const COASTER_WALK: CoasterWalk = walkCoaster();
