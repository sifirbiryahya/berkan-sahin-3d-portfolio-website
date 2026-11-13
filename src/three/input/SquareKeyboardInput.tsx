import { useFrame } from "@react-three/fiber";
import { useEffect, useState } from "react";

import { CHARACTER } from "@/config/character";
import { FRAME_PRIORITY, MAX_FRAME_DT_S } from "@/config/scene";
import { canWalk, useNavigationStore } from "@/store/navigation";
import { useSceneStore } from "@/store/scene";

import { stepFloorWalk, syncFloorMotion, type FloorMotion } from "../camera/fpsMath";
import { cancelTurn, stopPlayer, type PlayerSim } from "../character/playerSim";
import { useReducedMotion } from "../core/useReducedMotion";
import { endActivity, type SquareLife } from "../life/squareLife";
import { turnToward } from "../movement/steering";
import { isWalkable } from "../navigation/grid";
import { getWorldGrid } from "../navigation/worldGrid";
import { onControl, typesText } from "./keyTargets";
import {
  cameraForwardYaw,
  createSquareKeys,
  isRunKey,
  releaseSquareKeys,
  screenDirectionOf,
  squareIntent,
  walksWithSquareKeys,
} from "./squareKeys";

const { motion: MOTION } = CHARACTER;
const WALK = {
  maxSpeedMps: MOTION.maxSpeedMps,
  accelerationMps2: MOTION.keys.accelerationMps2,
  decelerationMps2: MOTION.keys.decelerationMps2,
};
const RUN = { ...WALK, maxSpeedMps: MOTION.run.speedMps };

/** May the keys walk the character now? Not during a door transition, a dialog or in a room. */
function keysWalk(): boolean {
  return !useSceneStore.getState().paused && canWalk(useNavigationStore.getState().phase);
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
 * Keys are ignored in a text field, on a focused control (a link or a button handles its own keys,
 * WCAG 2.1.4; the house labels use the arrows), with Ctrl, Alt or Meta held, while a dialog rests
 * the scene and during a door transition.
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
        if (event.defaultPrevented || typesText(event.target) || onControl(event.target)) return;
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
  }, [enabled, keys]);

  useFrame((_, delta) => {
    if (!enabled) return;
    const dt = Math.min(delta, MAX_FRAME_DT_S);
    const { follower } = sim;
    if (!keysWalk() || sim.hidden) {
      releaseSquareKeys(keys);
      syncFloorMotion(motion, follower.x, follower.z, true);
      return;
    }
    const walking = walksWithSquareKeys(keys);
    if (walking) takeOver(sim, life, reducedMotion);
    if (follower.moving) {
      // A click walk owns the character until a key takes it over.
      syncFloorMotion(motion, follower.x, follower.z, true);
      return;
    }
    if (!walking && motion.vx === 0 && motion.vz === 0) return;
    // A placement (a jump, the end of a door transition) may have moved the character.
    syncFloorMotion(motion, follower.x, follower.z, false);
    stepFloorWalk(
      motion,
      squareIntent(keys),
      cameraForwardYaw(),
      dt,
      keys.run ? RUN : WALK,
      (x, z) => isWalkable(getWorldGrid(), { x, z }),
    );
    stepCharacter(sim, motion, dt);
  }, FRAME_PRIORITY.squareKeys);

  return null;
}

/** A key walks: whatever the character was doing (a walk, a seat, petting) ends. */
function takeOver(sim: PlayerSim, life: SquareLife, reducedMotion: boolean): void {
  if (sim.activity.kind !== "none") endActivity(sim, life, reducedMotion);
  if (sim.follower.moving) {
    stopPlayer(sim);
    const navigation = useNavigationStore.getState();
    if (navigation.phase === "moving" || navigation.phase === "approachingDoor") {
      navigation.dispatch({ type: "CANCEL" });
    }
  }
  cancelTurn(sim);
}
