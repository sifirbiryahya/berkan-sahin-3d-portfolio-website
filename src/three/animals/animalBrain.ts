import {
  ANIMAL_BEHAVIOUR,
  ANIMAL_RULES,
  type AnimalGait,
  type AnimalKind,
  type AnimalSpec,
} from "@/config/animals";
import { degToRad } from "@/lib/geometry";

import { mulberry32, type Random } from "../geometry/rng";
import { createFollower, startPath, stepFollower, type FollowerState } from "../movement/follower";
import type { MotionConfig } from "../movement/steering";
import type { GroundPoint } from "../navigation/shapes";

/**
 * What one animal does, as a small state machine (pure: the frame loop steps it, tests drive it
 * with a fake world). It rests (stands, sits, lies or sniffs) for a while, then wanders to a
 * random free spot nearby; a cat runs away from the player who comes too close, a dog sometimes
 * trots after the player for a while. Under reduced motion nothing walks: the animal rests.
 */

export type AnimalActivity = "idle" | "sit" | "lie" | "sniff" | "walk" | "run" | "follow";

export interface AnimalBrain {
  id: string;
  kind: AnimalKind;
  follower: FollowerState;
  activity: AnimalActivity;
  /** Seconds left of the current rest (or of following). */
  timer: number;
  /** Seconds since the follow walk was last planned. */
  sinceReplan: number;
  /** Metres walked in total (drives the leg cycle). */
  walked: number;
  /** Held still (the player is coming to pet it, or petting it): the brain does nothing. */
  held: boolean;
  random: Random;
}

/** What the brain needs to know about the square, injected so tests can fake it. */
export interface BrainWorld {
  /** The player's position on the square, or null when there is no player to react to. */
  player: GroundPoint | null;
  /** A walkable route from one point to another (first point = from), or null. */
  route: (from: GroundPoint, to: GroundPoint) => readonly GroundPoint[] | null;
  /** Is this a good place to go (walkable, on the plaza)? */
  canStand: (point: GroundPoint) => boolean;
}

const RESTING: ReadonlySet<AnimalActivity> = new Set(["idle", "sit", "lie", "sniff"]);

export function isResting(activity: AnimalActivity): boolean {
  return RESTING.has(activity);
}

/** The follower settings of a gait. */
export function gaitMotion(gait: AnimalGait): MotionConfig {
  const { turn, arriveEpsilonM, minApproachSpeedMps } = ANIMAL_RULES;
  return {
    maxSpeedMps: gait.maxSpeedMps,
    accelerationMps2: gait.accelerationMps2,
    decelerationMps2: gait.decelerationMps2,
    arriveEpsilonM,
    minApproachSpeedMps,
    turn,
  };
}

const FULL_TURN = Math.PI * 2;
/** A blocked escape is retried this many degrees to either side, then twice that, and so on. */
const FLEE_FAN_DEG = 30;

export function createBrain(spec: AnimalSpec): AnimalBrain {
  const random = mulberry32(spec.seed);
  const brain: AnimalBrain = {
    id: spec.id,
    kind: spec.kind,
    follower: createFollower(spec.start.x, spec.start.z, random() * FULL_TURN),
    activity: "idle",
    timer: 0,
    sinceReplan: 0,
    walked: 0,
    held: false,
    random,
  };
  rest(brain);
  return brain;
}

function between(random: Random, [min, max]: readonly [number, number]): number {
  return min + (max - min) * random();
}

/** Start a resting activity, chosen by the weights of the kind. */
function rest(brain: AnimalBrain): void {
  const { rests } = ANIMAL_BEHAVIOUR[brain.kind];
  const total = rests.reduce((sum, option) => sum + option.weight, 0);
  let pick = brain.random() * total;
  const chosen = rests.find((option) => (pick -= option.weight) < 0) ?? rests[0];
  brain.activity = chosen?.activity ?? "idle";
  brain.timer = chosen ? between(brain.random, chosen.seconds) : 0;
  brain.follower.moving = false;
  brain.follower.speed = 0;
}

function distance(a: GroundPoint, b: GroundPoint): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

function position(brain: AnimalBrain): GroundPoint {
  return { x: brain.follower.x, z: brain.follower.z };
}

/** Walk (or run) to `to`; false when there is no way there. */
function goTo(
  brain: AnimalBrain,
  world: BrainWorld,
  to: GroundPoint,
  activity: "walk" | "run" | "follow",
): boolean {
  const waypoints = world.route(position(brain), to);
  if (waypoints === null || waypoints.length < 2) return false;
  const behaviour = ANIMAL_BEHAVIOUR[brain.kind];
  startPath(
    brain.follower,
    waypoints,
    gaitMotion(activity === "run" ? behaviour.run : behaviour.walk),
  );
  if (!brain.follower.moving) return false;
  brain.activity = activity;
  return true;
}

/** A random free spot a wander away. */
function wanderTarget(brain: AnimalBrain, world: BrainWorld): GroundPoint | null {
  const { wanderM } = ANIMAL_BEHAVIOUR[brain.kind];
  for (let i = 0; i < ANIMAL_RULES.targetTries; i += 1) {
    const angle = brain.random() * FULL_TURN;
    const reach = between(brain.random, wanderM);
    const point = {
      x: brain.follower.x + Math.cos(angle) * reach,
      z: brain.follower.z + Math.sin(angle) * reach,
    };
    if (world.canStand(point)) return point;
  }
  return null;
}

/** A spot `toM` metres away from the player, straight away from them (or the nearest that works). */
function fleeTarget(brain: AnimalBrain, world: BrainWorld, player: GroundPoint, toM: number) {
  const away = Math.atan2(brain.follower.z - player.z, brain.follower.x - player.x);
  for (let i = 0; i < ANIMAL_RULES.targetTries; i += 1) {
    // Fan out from straight away: 0, +30, -30, +60 ... degrees.
    const step = Math.ceil(i / 2) * (i % 2 === 0 ? -1 : 1) * degToRad(FLEE_FAN_DEG);
    const point = {
      x: brain.follower.x + Math.cos(away + step) * toM,
      z: brain.follower.z + Math.sin(away + step) * toM,
    };
    if (world.canStand(point)) return point;
  }
  return null;
}

/** The point `keepM` short of the player, on the line from the animal. */
function followTarget(brain: AnimalBrain, player: GroundPoint, keepM: number): GroundPoint {
  const gap = distance(position(brain), player);
  if (gap <= keepM) return position(brain);
  const share = (gap - keepM) / gap;
  return {
    x: brain.follower.x + (player.x - brain.follower.x) * share,
    z: brain.follower.z + (player.z - brain.follower.z) * share,
  };
}

/** A cat that the player came too close to runs off; true when it did. */
function maybeFlee(brain: AnimalBrain, world: BrainWorld): boolean {
  const { flee } = ANIMAL_BEHAVIOUR[brain.kind];
  const { player } = world;
  if (flee === null || player === null || brain.activity === "run") return false;
  // A cat that chose to follow the player (after being petted) does not run from them.
  if (brain.activity === "follow") return false;
  if (distance(position(brain), player) >= flee.fromM) return false;
  const target = fleeTarget(brain, world, player, flee.toM);
  return target !== null && goTo(brain, world, target, "run");
}

/** At the end of a rest a dog near the player may start following them. */
function maybeFollow(brain: AnimalBrain, world: BrainWorld): boolean {
  const { follow } = ANIMAL_BEHAVIOUR[brain.kind];
  const { player } = world;
  if (follow === null || player === null) return false;
  if (distance(position(brain), player) > follow.withinM) return false;
  if (brain.random() >= follow.chance) return false;
  brain.activity = "follow";
  brain.timer = follow.seconds;
  brain.sinceReplan = follow.replanS;
  return true;
}

function stepFollow(brain: AnimalBrain, world: BrainWorld, dt: number): void {
  const { follow } = ANIMAL_BEHAVIOUR[brain.kind];
  brain.timer -= dt;
  if (follow === null || world.player === null || brain.timer <= 0) {
    rest(brain);
    return;
  }
  brain.sinceReplan += dt;
  if (brain.sinceReplan >= follow.replanS) {
    brain.sinceReplan = 0;
    const target = followTarget(brain, world.player, follow.keepM);
    if (distance(position(brain), target) > ANIMAL_RULES.arriveEpsilonM) {
      const waypoints = world.route(position(brain), target);
      if (waypoints !== null)
        startPath(brain.follower, waypoints, gaitMotion(ANIMAL_BEHAVIOUR[brain.kind].walk));
    }
  }
  walkOn(brain, dt, ANIMAL_BEHAVIOUR[brain.kind].walk);
  brain.activity = "follow";
}

function walkOn(brain: AnimalBrain, dt: number, gait: AnimalGait): void {
  const before = position(brain);
  stepFollower(brain.follower, dt, gaitMotion(gait));
  brain.walked += distance(before, position(brain));
}

/** Is the player standing just ahead of a walking animal? */
function playerAhead(brain: AnimalBrain, player: GroundPoint | null): boolean {
  if (player === null) return false;
  const dx = player.x - brain.follower.x;
  const dz = player.z - brain.follower.z;
  if (Math.hypot(dx, dz) > ANIMAL_RULES.yieldM) return false;
  // Facing: 0 = +z, positive towards +x.
  return dx * Math.sin(brain.follower.yaw) + dz * Math.cos(brain.follower.yaw) > 0;
}

/** The player is coming to pet it: it sits down and waits (until `releaseAfterPet`). */
export function holdForPet(brain: AnimalBrain): void {
  brain.held = true;
  brain.activity = "sit";
  brain.follower.moving = false;
  brain.follower.speed = 0;
}

/**
 * Petting is over (or was called off): it gets up and, if it was petted, follows the player for a
 * while (a cat too). Under reduced motion it just rests again.
 */
export function releaseAfterPet(brain: AnimalBrain, petted: boolean, reducedMotion: boolean): void {
  brain.held = false;
  const { follow } = ANIMAL_BEHAVIOUR[brain.kind];
  if (!petted || follow === null || reducedMotion) {
    rest(brain);
    return;
  }
  brain.activity = "follow";
  brain.timer = follow.seconds;
  brain.sinceReplan = follow.replanS;
}

/** Advance the animal by `dt` seconds. */
export function stepBrain(
  brain: AnimalBrain,
  dt: number,
  world: BrainWorld,
  reducedMotion: boolean,
): void {
  if (brain.held) return;
  if (reducedMotion) {
    if (!isResting(brain.activity)) rest(brain);
    return;
  }
  if (maybeFlee(brain, world)) return;

  switch (brain.activity) {
    case "walk":
    case "run": {
      const behaviour = ANIMAL_BEHAVIOUR[brain.kind];
      if (brain.activity === "walk" && playerAhead(brain, world.player)) {
        rest(brain);
        return;
      }
      walkOn(brain, dt, brain.activity === "run" ? behaviour.run : behaviour.walk);
      if (!brain.follower.moving) rest(brain);
      return;
    }
    case "follow":
      stepFollow(brain, world, dt);
      return;
    default: {
      brain.timer -= dt;
      if (brain.timer > 0) return;
      if (maybeFollow(brain, world)) return;
      const target = wanderTarget(brain, world);
      if (target === null || !goTo(brain, world, target, "walk")) rest(brain);
    }
  }
}
