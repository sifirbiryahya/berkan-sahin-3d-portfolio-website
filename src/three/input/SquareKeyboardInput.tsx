import { useFrame } from "@react-three/fiber";
import { useEffect, useState } from "react";

import { CHARACTER } from "@/config/character";
import { FRAME_PRIORITY, MAX_FRAME_DT_S } from "@/config/scene";
import { VEHICLE_IDS } from "@/config/vehicleTypes";
import { canWalk, useNavigationStore } from "@/store/navigation";
import { useSceneStore } from "@/store/scene";
import { currentSettings } from "@/store/settings";

import { stepFloorWalk, syncFloorMotion, type FloorMotion } from "../camera/fpsMath";
import { cancelTurn, stopPlayer, type PlayerSim } from "../character/playerSim";
import { useReducedMotion } from "../core/useReducedMotion";
import { vehicleOf } from "../life/driving";
import { standUp, type SquareLife } from "../life/squareLife";
import { turnToward } from "../movement/steering";
import { isWalkable } from "../navigation/grid";
import { getWorldGrid } from "../navigation/worldGrid";
import { clearControl, controlFromKeys } from "../vehicles/steer";
import { letterBlocked, typesText } from "./keyTargets";
import {
  cameraForwardYaw,
  createSquareKeys,
  isRunKey,
  releaseSquareKeys,
  screenDirectionOf,
  walksWithSquareKeys,
  writeSquareIntent,
} from "./squareKeys";

const { motion: MOTION } = CHARACTER;
/** The camera's angle is fixed: "up" is always this heading. */
const FORWARD_YAW = cameraForwardYaw();
const WALK = {
  maxSpeedMps: MOTION.maxSpeedMps,
  accelerationMps2: MOTION.keys.accelerationMps2,
  decelerationMps2: MOTION.keys.decelerationMps2,
};
const RUN = { ...WALK, maxSpeedMps: MOTION.run.speedMps };

// Reused every frame: nothing is allocated by a key walk.
const intent = { forward: 0, strafe: 0 };
const probePoint = { x: 0, z: 0 };
function walkable(x: number, z: number): boolean {
  probePoint.x = x;
  probePoint.z = z;
  return isWalkable(getWorldGrid(), probePoint);
}

/** May the keys walk the character now? Not during a door transition, a dialog or in a room. */
function keysWalk(): boolean {
  return !useSceneStore.getState().paused && canWalk(useNavigationStore.getState().phase);
}

/** No key steers a vehicle. */
function releaseVehicles(life: SquareLife): void {
  for (const id of VEHICLE_IDS) clearControl(vehicleOf(life, id).control);
}

/** Moves the character to the key walk's new place, turning it smoothly the way it goes. */
function stepCharacter(sim: PlayerSim, motion: FloorMotion, dt: number): void {
  const { follower } = sim;
  follower.x = motion.x;
  follower.z = motion.z;
  follower.speed = Math.hypot(motion.vx, motion.vz);
  if (follower.speed > 0) {
    follower.yaw = turnToward(follower.yaw, Math.atan2(motion.vx, motion.vz), MOTION.turn, dt);
  }
  sim.target.x = motion.x;
  sim.target.z = motion.z;
}

/**
 * Walking the outdoor world with the keyboard (docs/adr/0019): W A S D or the arrows move the
 * character the way they point on the screen, Shift runs. Clicking to walk stays as it was; a key
 * that walks ends a click walk, a walk to a house (the navigation machine is told) and sitting or
 * petting. The character slides along what it bumps into (the walkable grid decides).
 *
 * While the character drives a vehicle (the boat, a bumper car) the same keys steer it instead (the
 * heading they point at on the screen, Shift boosts): they are written into the vehicle's control and
 * the character stays aboard.
 *
 * Keys are ignored in a text field, the letters on a focused control (WCAG 2.1.4: the arrows still
 * walk there, unless the control used them, as the house plaques and the districts list do), with
 * Ctrl, Alt or Meta held, while a dialog rests the scene and during a door transition.
 */
export function SquareKeyboardInput({
  sim,
  life,
  enabled,
}: {
  sim: PlayerSim;
  life: SquareLife;
  /** False while a room is shown (it has its own keys). */
  enabled: boolean;
}) {
  const reducedMotion = useReducedMotion();
  const [keys] = useState(createSquareKeys);
  const [motion] = useState((): FloorMotion => ({
    x: sim.follower.x,
    z: sim.follower.z,
    vx: 0,
    vz: 0,
  }));

  useEffect(() => {
    if (!enabled) return undefined;
    const controller = new AbortController();
    const { signal } = controller;
    const onKey = (pressed: boolean) => (event: KeyboardEvent) => {
      if (isRunKey(event.code)) {
        keys.run = pressed;
        return;
      }
      const direction = screenDirectionOf(event.code);
      if (direction === null) return;
      if (pressed) {
        if (event.ctrlKey || event.altKey || event.metaKey) return;
        if (event.defaultPrevented || typesText(event.target)) return;
        const driving = sim.activity.kind === "driving";
        if (letterBlocked(event.code, event.target, currentSettings().letterKeys, driving)) return;
        if (!keysWalk()) return;
        // The arrows would scroll the page; here they walk.
        event.preventDefault();
      }
      keys[direction] = pressed;
    };
    document.addEventListener("keydown", onKey(true), { signal });
    document.addEventListener("keyup", onKey(false), { signal });
    const release = () => releaseSquareKeys(keys);
    window.addEventListener("blur", release, { signal });
    document.addEventListener("visibilitychange", release, { signal });
    return () => {
      controller.abort();
      release();
    };
  }, [enabled, keys, sim]);

  // Leaving (a room is shown, or the scene goes): a key walk must not leave its speed behind, or
  // the body would keep its gait on the spot.
  useEffect(() => {
    if (enabled) return undefined;
    haltKeyWalk(sim, motion);
    return undefined;
  }, [enabled, sim, motion]);
  useEffect(() => () => haltKeyWalk(sim, motion), [sim, motion]);

  useFrame((_, delta) => {
    if (!enabled) return;
    const dt = Math.min(delta, MAX_FRAME_DT_S);
    const { follower } = sim;
    if (!keysWalk() || sim.hidden) {
      releaseSquareKeys(keys);
      haltKeyWalk(sim, motion);
      releaseVehicles(life);
      return;
    }
    if (sim.activity.kind === "riding" && sim.activity.phase !== "waiting") {
      // Riding a ride of the fun fair (perhaps high up): the walking keys do nothing. "İn" or Escape
      // stops the ride and gets off. Still waiting on the platform, a key walk leaves (`takeOver`).
      haltKeyWalk(sim, motion);
      return;
    }
    if (sim.activity.kind === "driving") {
      // The keys steer the vehicle (its driver reads the control); they do not stand the character up.
      controlFromKeys(keys, vehicleOf(life, sim.activity.vehicleId).control);
      haltKeyWalk(sim, motion);
      return;
    }
    releaseVehicles(life);
    const walking = walksWithSquareKeys(keys);
    if (walking) takeOver(sim, life, reducedMotion);
    // Still getting up from a station of the gym: a key held down walks once it stands.
    if (sim.activity.kind === "exercising") return;
    if (follower.moving) {
      // A click walk owns the character until a key takes it over.
      syncFloorMotion(motion, follower.x, follower.z, true);
      return;
    }
    if (!walking && motion.vx === 0 && motion.vz === 0) return;
    // A placement (a jump, the end of a door transition) may have moved the character.
    syncFloorMotion(motion, follower.x, follower.z, false);
    writeSquareIntent(keys, intent);
    stepFloorWalk(motion, intent, FORWARD_YAW, dt, keys.run ? RUN : WALK, walkable);
    stepCharacter(sim, motion, dt);
  }, FRAME_PRIORITY.squareKeys);

  return null;
}

/**
 * Stops a key walk where it is: the motion and, unless a route walk owns the character, its speed
 * (the body's gait reads it; only a route walk zeroes it by itself).
 */
function haltKeyWalk(sim: PlayerSim, motion: FloorMotion): void {
  const { follower } = sim;
  syncFloorMotion(motion, follower.x, follower.z, true);
  if (!follower.moving) follower.speed = 0;
}

/**
 * A key walks: whatever the character was doing ends. A walk in progress stops; a walk to a house
 * or a district is cancelled in the navigation machine, even when the character already stands at
 * the door (`approachingDoor`: the follower has stopped there, but the door would still open and
 * pull it in). Sitting and petting end too.
 */
function takeOver(sim: PlayerSim, life: SquareLife, reducedMotion: boolean): void {
  // A seated character stands where it sat down from, one who used an apparatus where its route
  // ends (`standUp`): the seat itself is inside its obstacle, and a key walk starting there would
  // slide through the bench or the swing frame.
  if (sim.activity.kind !== "none") standUp(sim, life, reducedMotion);
  if (sim.follower.moving) stopPlayer(sim);
  const navigation = useNavigationStore.getState();
  if (navigation.phase === "moving" || navigation.phase === "approachingDoor") {
    navigation.dispatch({ type: "CANCEL" });
  }
  cancelTurn(sim);
}
