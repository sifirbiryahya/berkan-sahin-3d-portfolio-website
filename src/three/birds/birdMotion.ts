import { GULLS, PIGEONS } from "@/config/birds";
import { FOUNTAIN } from "@/config/world";
import { degToRad } from "@/lib/geometry";

import { mulberry32, type Random } from "../geometry/rng";
import type { GroundPoint } from "../navigation/shapes";

/**
 * How the birds move, pure: a gull's place on its circle at a given time, and a small state
 * machine per pigeon (walk a step, peck, fly off when the player comes close, land further round
 * the fountain). The frame loop turns the resulting `BirdPose` into instance matrices.
 */

/** Where a bird is and how it is turned; `flap` is how strongly its wings beat (0..1). */
export interface BirdPose {
  x: number;
  y: number;
  z: number;
  /** Facing (0 = +z, towards +x positive), nose pitch (positive = down) and roll (bank). */
  yaw: number;
  pitch: number;
  roll: number;
  flap: number;
}

export function createBirdPose(): BirdPose {
  return { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, flap: 0 };
}

const FULL_TURN = Math.PI * 2;
const HALF = 0.5;
/** A flight's heading is read from a point this many radians further along its arc. */
const HEADING_PROBE = 0.01;

function between(random: Random, [min, max]: readonly [number, number]): number {
  return min + (max - min) * random();
}

/* -------------------------------------------------------------------------------------------- */
/* Gulls                                                                                         */
/* -------------------------------------------------------------------------------------------- */

export interface GullFlight {
  cx: number;
  cz: number;
  radius: number;
  height: number;
  /** Radians per second; negative circles the other way. */
  rate: number;
  phase: number;
}

/** The circles of `count` gulls, repeatable from the seed. */
export function gullFlights(count: number, seed: number = GULLS.seed): GullFlight[] {
  const random = mulberry32(seed);
  return Array.from({ length: count }, (_, i) => ({
    cx: GULLS.center.x + (random() - HALF) * 2 * GULLS.spreadM,
    cz: GULLS.center.z + (random() - HALF) * 2 * GULLS.spreadM,
    radius: between(random, GULLS.radiusM),
    height: between(random, GULLS.heightM),
    rate: between(random, GULLS.turnRate) * (i % 2 === 0 ? 1 : -1),
    phase: random() * FULL_TURN,
  }));
}

/** A gull's pose at `time` seconds. */
export function gullPose(flight: GullFlight, time: number, out: BirdPose): BirdPose {
  const angle = flight.phase + flight.rate * time;
  out.x = flight.cx + Math.cos(angle) * flight.radius;
  out.z = flight.cz + Math.sin(angle) * flight.radius;
  out.y = flight.height + Math.sin(time * GULLS.bobRate + flight.phase) * GULLS.bobM;
  // The way it flies: along the circle's tangent, in the direction of travel.
  const direction = Math.sign(flight.rate) || 1;
  out.yaw = Math.atan2(-Math.sin(angle) * direction, Math.cos(angle) * direction);
  out.pitch = 0;
  out.roll = GULLS.bank * direction;
  // Mostly gliding: the flapping swells and fades on a slow wave.
  const wave = Math.sin(time * GULLS.flapWaveRate + flight.phase);
  out.flap = Math.max(0, wave);
  return out;
}

/* -------------------------------------------------------------------------------------------- */
/* Pigeons                                                                                       */
/* -------------------------------------------------------------------------------------------- */

export interface Pigeon {
  /** Polar place round the fountain: angle (radians) and distance. */
  angle: number;
  ring: number;
  yaw: number;
  mode: "ground" | "flying";
  /** Seconds until the next step (on the ground), or of the flight so far. */
  timer: number;
  /** A step under way: where to (polar), or null. */
  stepTo: { angle: number; ring: number } | null;
  flight: { fromAngle: number; toAngle: number; fromRing: number; toRing: number } | null;
  phase: number;
  random: Random;
}

export function createPigeons(count: number, seed: number = PIGEONS.seed): Pigeon[] {
  const random = mulberry32(seed);
  // The flock starts together on the camera's side of the fountain (south, +z).
  const start = Math.PI / 2;
  return Array.from({ length: count }, () => ({
    angle: start + (random() - HALF),
    ring: between(random, PIGEONS.ringM),
    yaw: random() * FULL_TURN,
    mode: "ground" as const,
    timer: between(random, PIGEONS.stepEveryS),
    stepTo: null,
    flight: null,
    phase: random() * FULL_TURN,
    random,
  }));
}

function groundPoint(angle: number, ring: number): GroundPoint {
  return {
    x: FOUNTAIN.position.x + Math.cos(angle) * ring,
    z: FOUNTAIN.position.z + Math.sin(angle) * ring,
  };
}

/** Advance one pigeon by `dt` seconds. */
export function stepPigeon(
  pigeon: Pigeon,
  dt: number,
  player: GroundPoint | null,
  reducedMotion: boolean,
): void {
  if (pigeon.mode === "flying" && pigeon.flight) {
    pigeon.timer += dt;
    // Under reduced motion a flight under way lands at once.
    if (reducedMotion || pigeon.timer >= PIGEONS.flightS) {
      pigeon.angle = pigeon.flight.toAngle;
      pigeon.ring = pigeon.flight.toRing;
      pigeon.mode = "ground";
      pigeon.flight = null;
      pigeon.timer = between(pigeon.random, PIGEONS.stepEveryS);
    }
    return;
  }
  const here = groundPoint(pigeon.angle, pigeon.ring);
  if (!reducedMotion && player !== null) {
    const gap = Math.hypot(player.x - here.x, player.z - here.z);
    if (gap < PIGEONS.scareM) {
      const turn = between(pigeon.random, PIGEONS.flightTurn) * (pigeon.random() < HALF ? -1 : 1);
      pigeon.mode = "flying";
      pigeon.timer = 0;
      pigeon.stepTo = null;
      pigeon.flight = {
        fromAngle: pigeon.angle,
        toAngle: pigeon.angle + turn,
        fromRing: pigeon.ring,
        toRing: between(pigeon.random, PIGEONS.ringM),
      };
      return;
    }
  }
  if (reducedMotion) return;
  if (pigeon.stepTo) {
    const target = groundPoint(pigeon.stepTo.angle, pigeon.stepTo.ring);
    const dx = target.x - here.x;
    const dz = target.z - here.z;
    const left = Math.hypot(dx, dz);
    const move = PIGEONS.stepSpeed * dt;
    pigeon.yaw = Math.atan2(dx, dz);
    if (left <= move) {
      pigeon.angle = pigeon.stepTo.angle;
      pigeon.ring = pigeon.stepTo.ring;
      pigeon.stepTo = null;
    } else {
      const share = move / left;
      pigeon.angle += (pigeon.stepTo.angle - pigeon.angle) * share;
      pigeon.ring += (pigeon.stepTo.ring - pigeon.ring) * share;
    }
    return;
  }
  pigeon.timer -= dt;
  if (pigeon.timer > 0) return;
  pigeon.timer = between(pigeon.random, PIGEONS.stepEveryS);
  const reach = between(pigeon.random, PIGEONS.stepM);
  const ring = Math.min(
    Math.max(pigeon.ring + (pigeon.random() - HALF) * reach, PIGEONS.ringM[0]),
    PIGEONS.ringM[1],
  );
  pigeon.stepTo = { angle: pigeon.angle + (pigeon.random() - HALF) * (reach / pigeon.ring), ring };
}

/** A pigeon's pose: on the ground (pecking while it stands), or on its flight's arc. */
export function pigeonPose(pigeon: Pigeon, time: number, reducedMotion: boolean, out: BirdPose) {
  if (pigeon.mode === "flying" && pigeon.flight) {
    const t = Math.min(pigeon.timer / PIGEONS.flightS, 1);
    const { fromAngle, toAngle, fromRing, toRing } = pigeon.flight;
    const angle = fromAngle + (toAngle - fromAngle) * t;
    const ring = fromRing + (toRing - fromRing) * t;
    const point = groundPoint(angle, ring);
    const ahead = groundPoint(angle + Math.sign(toAngle - fromAngle) * HEADING_PROBE, ring);
    out.x = point.x;
    out.z = point.z;
    out.y = Math.sin(t * Math.PI) * PIGEONS.flightHeightM;
    out.yaw = Math.atan2(ahead.x - point.x, ahead.z - point.z);
    out.pitch = 0;
    out.roll = 0;
    out.flap = 1;
    return out;
  }
  const point = groundPoint(pigeon.angle, pigeon.ring);
  out.x = point.x;
  out.z = point.z;
  out.y = 0;
  out.yaw = pigeon.yaw;
  out.roll = 0;
  out.flap = 0;
  // Standing still it pecks: the body dips now and then.
  const peck =
    pigeon.stepTo || reducedMotion
      ? 0
      : Math.max(0, Math.sin(time * PIGEONS.peckRate + pigeon.phase));
  out.pitch = peck ** 2 * degToRad(PIGEONS.peckDeg);
  return out;
}
