import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import type { Group } from "three";

import { BOAT_LEAN } from "@/config/pier/boat";
import { BOAT_MOTION, FRAME_PRIORITY, MAX_FRAME_DT_S } from "@/config/scene";
import { SEA_LEVEL } from "@/config/world";
import { degToRad } from "@/lib/geometry";

import { createBoat } from "../builders/createBoat";
import { damp } from "../camera/rigMath";
import { useReducedMotion } from "../core/useReducedMotion";
import { disposeObject3D } from "../geometry/dispose";
import { allMaterials, type MaterialSet } from "../materials/createMaterialSet";
import type { ModelSet } from "../models/modelSet";
import { vehicleModeOf } from "../life/driving";
import type { SquareLife } from "../life/squareLife";
import type { PlayerSim } from "../character/playerSim";
import type { DistrictState } from "../world/districtState";
import { dockBoat, isDocked, stepDriven, type BoatRuntime } from "./vehicleRuntime";
import { Wake } from "./Wake";

export interface BoatDriverProps {
  life: SquareLife;
  sim: PlayerSim;
  materials: MaterialSet;
  /** The baked models: the boat is the Watercraft Pack's speed boat when it is there. */
  models: ModelSet;
  /** The districts built so far: the boat appears with the pier it is moored at. */
  districts: DistrictState;
  /** The square is on the screen (a room pauses it). */
  active: boolean;
}

/**
 * The pivot's moves are made by plain functions (the React compiler may not see an object that a
 * hook returned being written to inside a component).
 */
function setBoatVisible(boat: Group, visible: boolean): void {
  boat.visible = visible;
}

function driving(sim: PlayerSim): boolean {
  return sim.activity.kind === "driving" && sim.activity.vehicleId === "boat";
}

function setPivot(runtime: BoatRuntime, pivot: Group | null): void {
  runtime.pivot = pivot;
}

/** Yaw outermost, so the lean stays about the boat's own axes. */
function setYawFirst(boat: Group): void {
  boat.rotation.order = "YXZ";
}

function placeBoat(
  boat: Group,
  x: number,
  y: number,
  z: number,
  pitch: number,
  yaw: number,
  roll: number,
): void {
  boat.position.set(x, y, z);
  // The bow up is a negative turn about x (the boat's bow is +z).
  boat.rotation.set(-pitch, yaw, roll);
}

/**
 * The motor boat (stage 12E, docs/adr/0020): it owns the boat's mesh (one draw call, built here and
 * not as a part of the pier, whose district is hidden when the camera is far away: the boat sails
 * out of the pier's sight) and its wake, and every frame steps the boat's simulation, before the
 * character's activity seats the rider on it (`FRAME_PRIORITY.vehicle`). A boat nobody drives is
 * moored; one that is driven goes where the keys or the autopilot take it. The pivot is moved and
 * tilted here: moored it bobs and sways like the sailing ships, driven it noses up with speed and
 * heels into turns; under reduced motion it neither bobs nor heels (driving still works). Nothing
 * is allocated per frame.
 */
export function BoatDriver({ life, sim, materials, models, districts, active }: BoatDriverProps) {
  const reducedMotion = useReducedMotion();
  const boat = useMemo<Group>(() => {
    const group = createBoat(materials, models);
    // Hidden until the pier it is moored at is built.
    setBoatVisible(group, false);
    return group;
  }, [materials, models]);
  const time = useRef(0);
  const lean = useRef({ pitch: 0, roll: 0, sway: 0 });

  useEffect(() => {
    setYawFirst(boat);
    setPivot(life.boat, boat);
    return () => {
      setPivot(life.boat, null);
      // The shared materials stay: only the boat's own geometry is freed.
      disposeObject3D(boat, new Set(allMaterials(materials)));
    };
  }, [life, boat, materials]);

  useFrame((_, delta) => {
    // The boat shows with the pier it is moored at (the pier is built after the square, and its
    // district is hidden from afar): without it the boat would float there. While it is driven it
    // always shows (it sails out of the pier's sight).
    setBoatVisible(boat, (districts.groups.get("pier")?.visible ?? false) || driving(sim));
    if (!active) return;
    const dt = Math.min(delta, MAX_FRAME_DT_S);
    const { state } = life.boat;
    // Nobody drives it (the ride ended some way or other): it is at its mooring.
    if (!driving(sim) && !isDocked(life.boat)) dockBoat(life.boat);
    const mode = vehicleModeOf(sim, "boat");
    stepDriven(life.boat, mode, dt);

    const { motor } = BOAT_MOTION;
    let y = SEA_LEVEL;
    let swayGoal = 0;
    let pitchGoal = 0;
    let rollGoal = 0;
    if (!reducedMotion) {
      time.current += dt;
      const t = time.current;
      y += Math.sin(t * BOAT_MOTION.bobSpeed + motor.phase) * motor.bobAmplitude;
      if (mode === "idle" && state.speed === 0) {
        // At its mooring: it sways a little like the sailing ships at anchor.
        swayGoal = Math.sin(t * BOAT_MOTION.swaySpeed + motor.phase) * degToRad(motor.swayDeg);
        pitchGoal = Math.sin(t * BOAT_MOTION.rollSpeed + motor.phase) * motor.pitchAmplitude;
        rollGoal =
          Math.sin(t * BOAT_MOTION.rollSpeed * BOAT_MOTION.rollRatio + motor.phase) *
          motor.rollAmplitude;
      } else {
        // Driven: the bow rises with the speed and it heels into the turn (the right turn lowers its right side).
        pitchGoal = Math.min(BOAT_LEAN.maxPitch, state.speed * BOAT_LEAN.pitchPerMps);
        rollGoal = Math.max(
          -BOAT_LEAN.maxRoll,
          Math.min(BOAT_LEAN.maxRoll, -life.boat.yawRate * BOAT_LEAN.rollPerRadS),
        );
      }
    }
    const current = lean.current;
    // Under reduced motion every goal is 0: no lean to ease. The sway fades as the boat sets off.
    current.sway = reducedMotion ? 0 : damp(current.sway, swayGoal, BOAT_LEAN.smoothing, dt);
    current.pitch = reducedMotion ? 0 : damp(current.pitch, pitchGoal, BOAT_LEAN.smoothing, dt);
    current.roll = reducedMotion ? 0 : damp(current.roll, rollGoal, BOAT_LEAN.smoothing, dt);
    placeBoat(boat, state.x, y, state.z, current.pitch, state.yaw + current.sway, current.roll);
  }, FRAME_PRIORITY.vehicle);

  return (
    <>
      <primitive object={boat} dispose={null} />
      <Wake boat={life.boat} active={active} />
    </>
  );
}
