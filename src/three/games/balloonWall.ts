import { BALLOON_COUNT, BALLOON_RULES } from "@/config/lunapark/balloonRules";
import {
  BALLOON_LEFT_X,
  BALLOON_STALL,
  BALLOON_WALL,
  toStallFrame,
} from "@/config/lunapark/balloonStall";
import { FULL_TURN, type Vec3 } from "@/lib/geometry";

/**
 * The wall of balloons as the scene moves it (stage 18): the rows sliding to and fro, the dart in the
 * air, the balloons that are popping, and which balloon a click means. The game itself (who is
 * popped, how many darts are left) is `lib/balloonGame.ts`; this only follows it. Pure maths on a
 * plain mutable state in the stall's frame; nothing is allocated per frame.
 */
export interface BalloonWall {
  /** How long the rows have been sliding. */
  slideS: number;
  /** How far the rows' slide is in force, 0 (hanging still) to 1: it comes in and fades out. */
  slideShare: number;
  /** Per balloon the seconds since the dart hit it; -1 while it hangs. */
  popS: number[];
  dart: {
    /** The balloon it flies to; null: past them. */
    balloon: number | null;
    /** Seconds in the air; -1: none is. */
    flownS: number;
    /** Where it hits. */
    to: Vec3;
  };
  /** The number of the last dart taken from the game (`shot.count`). */
  seenShot: number;
  /** Where the last click met the board (a dart that misses flies there). */
  aim: Vec3;
}

export function createBalloonWall(): BalloonWall {
  return {
    slideS: 0,
    slideShare: 0,
    popS: Array.from({ length: BALLOON_COUNT }, () => -1),
    dart: { balloon: null, flownS: -1, to: { x: 0, y: 0, z: 0 } },
    seenShot: 0,
    aim: { ...BALLOON_WALL.board.center },
  };
}

const {
  columnM,
  rowM,
  bottomY,
  z: WALL_Z,
  balloon: BALLOON,
  slide,
  pop,
  dart: DART,
} = BALLOON_WALL;

/** The middle of a balloon where it hangs now. */
export function balloonMiddle(index: number, wall: BalloonWall, out: Vec3): Vec3 {
  const row = Math.floor(index / BALLOON_RULES.columns);
  const column = index % BALLOON_RULES.columns;
  const phase = (wall.slideS / slide.periodS) * FULL_TURN + row * slide.rowPhaseRad;
  out.x = BALLOON_LEFT_X + column * columnM + Math.sin(phase) * slide.amplitudeM * wall.slideShare;
  // The first row is the top one, as it is read.
  out.y = bottomY + (BALLOON_RULES.rows - 1 - row) * rowM + BALLOON.middleM;
  out.z = WALL_Z;
  return out;
}

/** How large a balloon is drawn: 1 while it hangs, a little more as it bursts, 0 once it is gone. */
export function balloonSize(index: number, wall: BalloonWall): number {
  const since = wall.popS[index] ?? -1;
  if (since < 0) return 1;
  return since >= pop.seconds ? 0 : 1 + pop.swell * (since / pop.seconds);
}

const middle: Vec3 = { x: 0, y: 0, z: 0 };

/** The dart gets there: its balloon bursts (`atOnce`: is simply gone, under reduced motion). */
function land(wall: BalloonWall, atOnce = false): void {
  const { dart } = wall;
  if (dart.balloon !== null) wall.popS[dart.balloon] = atOnce ? pop.seconds : 0;
  dart.flownS = -1;
}

/** Everything hangs again (a new game). */
function resetWall(wall: BalloonWall): void {
  wall.popS.fill(-1);
  wall.dart.flownS = -1;
  wall.seenShot = 0;
}

/**
 * One frame of the wall. `shot` is the game's last dart: a new one is thrown (under reduced motion
 * the balloon is simply gone). `sliding`: a game is on, the rows move.
 */
export function stepWall(
  wall: BalloonWall,
  shot: { balloon: number | null; count: number },
  sliding: boolean,
  dt: number,
  reducedMotion: boolean,
): void {
  const { dart } = wall;
  for (let index = 0; index < wall.popS.length; index += 1) {
    const since = wall.popS[index] ?? -1;
    if (since >= 0) wall.popS[index] = since + dt;
  }
  if (dart.flownS >= 0) {
    dart.flownS += dt;
    // Under reduced motion no dart is seen in the air, also one thrown before it was asked for.
    if (reducedMotion || dart.flownS >= DART.flightS) land(wall, reducedMotion);
  }
  if (shot.count < wall.seenShot) resetWall(wall);
  if (shot.count > wall.seenShot) {
    // Thrown before the last one landed: that one lands now.
    if (dart.flownS >= 0) land(wall);
    wall.seenShot = shot.count;
    dart.balloon = shot.balloon;
    dart.flownS = 0;
    const to = shot.balloon === null ? wall.aim : balloonMiddle(shot.balloon, wall, middle);
    dart.to.x = to.x;
    dart.to.y = to.y;
    dart.to.z = to.z;
    if (reducedMotion) land(wall, true);
  }
  const goal = sliding && !reducedMotion ? 1 : 0;
  const step = dt / slide.periodS;
  wall.slideShare = reducedMotion
    ? 0
    : Math.min(Math.max(goal, wall.slideShare - step), wall.slideShare + step);
  if (wall.slideShare > 0) wall.slideS += dt;
  else wall.slideS = 0;
}

/** Where the dart in the air is and which way it points, or false when there is none. */
export function dartPose(wall: BalloonWall, at: Vec3, way: Vec3): boolean {
  const { flownS, to } = wall.dart;
  if (flownS < 0) return false;
  const { from, flightS, arcM } = DART;
  const t = Math.min(flownS / flightS, 1);
  at.x = from.x + (to.x - from.x) * t;
  at.y = from.y + (to.y - from.y) * t + arcM * Math.sin(Math.PI * t);
  at.z = from.z + (to.z - from.z) * t;
  way.x = to.x - from.x;
  way.y = to.y - from.y + arcM * Math.PI * Math.cos(Math.PI * t);
  way.z = to.z - from.z;
  return true;
}

/**
 * What a click along a ray (world) means: the balloon it goes through (the nearest to it of those
 * within `hitRadiusM`), `"miss"` when it meets the board between them, or null beside the board.
 * Balloons that are gone (`popped`) are looked through. The place it met is kept as the aim.
 */
export function pickBalloon(
  wall: BalloonWall,
  popped: readonly boolean[],
  origin: Vec3,
  direction: Vec3,
): number | "miss" | null {
  const o = toStallFrame(origin.x - BALLOON_STALL.x, origin.z - BALLOON_STALL.z);
  const d = toStallFrame(direction.x, direction.z);
  // From behind the board, or along it: nothing.
  if (d.z >= 0 || o.z <= WALL_Z) return null;
  const t = (WALL_Z - o.z) / d.z;
  const x = o.x + d.x * t;
  const y = origin.y + direction.y * t;
  let best: number | null = null;
  let nearest: number = BALLOON.hitRadiusM;
  for (let index = 0; index < BALLOON_COUNT; index += 1) {
    if (popped[index]) continue;
    balloonMiddle(index, wall, middle);
    const distance = Math.hypot(middle.x - x, middle.y - y);
    if (distance > nearest) continue;
    nearest = distance;
    best = index;
  }
  if (best !== null) return best;
  const { center, size } = BALLOON_WALL.board;
  if (Math.abs(x - center.x) > size.x / 2 || Math.abs(y - center.y) > size.y / 2) return null;
  wall.aim.x = x;
  wall.aim.y = y;
  wall.aim.z = WALL_Z;
  return "miss";
}
