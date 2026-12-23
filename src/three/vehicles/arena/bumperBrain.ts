import { BUMPER_AREA, BUMPER_BRAIN, BUMPER_RIVALS } from "@/config/lunapark/bumper";
import { between, mulberry32, type Random } from "@/three/geometry/rng";

import type { VehicleState } from "../collide";
import type { VehicleInput } from "../vehicleSim";

/**
 * The driver of a rival bumper car (stage 18): it heads for a random spot of the floor, now and then
 * for the visitor's car, and picks a new goal when it gets there, when that takes too long, when it
 * is stuck and after a bump. Seeded, so every visit plays the same; plain state, no allocation.
 */
export interface BumperBrain {
  random: Random;
  /** Its own top speed, a share of the visitor's. */
  throttle: number;
  goal: { x: number; z: number };
  /** The goal is the visitor's car: it moves along with it. */
  chasing: boolean;
  /** Seconds until the goal is given up. */
  goalLeftS: number;
  stuckS: number;
  /** How long it lets itself be stuck, and how long it still coasts after a bump. */
  patienceS: number;
  dazeS: number;
}

export function createBumperBrain(index: number): BumperBrain {
  const random = mulberry32(BUMPER_BRAIN.seed + index);
  const { min, max } = BUMPER_BRAIN.throttle;
  // Spread over the range, so no two rivals keep the same pace.
  const share = (index + random()) / BUMPER_RIVALS.length;
  return {
    random,
    throttle: min + (max - min) * share,
    goal: { x: 0, z: 0 },
    chasing: false,
    goalLeftS: 0,
    stuckS: 0,
    patienceS: BUMPER_BRAIN.stuckS.min,
    dazeS: 0,
  };
}

function pickGoal(brain: BumperBrain, mayChase: boolean): void {
  const { random } = brain;
  const { chaseShare, chaseS, goalS, edgeM, stuckS } = BUMPER_BRAIN;
  brain.chasing = mayChase && random() < chaseShare;
  brain.goalLeftS = brain.chasing ? chaseS : goalS;
  brain.stuckS = 0;
  brain.patienceS = between(random, stuckS.min, stuckS.max);
  brain.goal.x = between(random, BUMPER_AREA.minX + edgeM, BUMPER_AREA.maxX - edgeM);
  brain.goal.z = between(random, BUMPER_AREA.minZ + edgeM, BUMPER_AREA.maxZ - edgeM);
}

/** A round begins: it sets off for a spot of its own. */
export function wakeBrain(brain: BumperBrain): void {
  brain.dazeS = 0;
  pickGoal(brain, false);
}

/** It was bumped: it coasts for a moment and then goes somewhere else. */
export function dazeBrain(brain: BumperBrain): void {
  brain.dazeS = BUMPER_BRAIN.dazeS;
  brain.goalLeftS = 0;
}

/** What the rival asks of its car this frame, written into `out`. `target` is the visitor's car. */
export function think(
  brain: BumperBrain,
  state: VehicleState,
  target: VehicleState,
  dt: number,
  out: VehicleInput,
): void {
  out.headingX = 0;
  out.headingZ = 0;
  out.throttle = 0;
  out.boost = false;
  if (brain.dazeS > 0) {
    brain.dazeS -= dt;
    return;
  }
  brain.goalLeftS -= dt;
  brain.stuckS = state.speed < BUMPER_BRAIN.stuckMps ? brain.stuckS + dt : 0;
  const reached =
    !brain.chasing &&
    Math.hypot(brain.goal.x - state.x, brain.goal.z - state.z) <= BUMPER_BRAIN.reachM;
  if (brain.stuckS >= brain.patienceS) pickGoal(brain, false);
  else if (reached || brain.goalLeftS <= 0) pickGoal(brain, true);
  if (brain.chasing) {
    brain.goal.x = target.x;
    brain.goal.z = target.z;
  }
  out.headingX = brain.goal.x - state.x;
  out.headingZ = brain.goal.z - state.z;
  out.throttle = brain.throttle;
}
