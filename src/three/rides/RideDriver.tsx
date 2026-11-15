import { useFrame } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { InstancedMesh, type Object3D } from "three";

import { LUNAPARK_NAMES, type RideId } from "@/config/lunapark/names";
import { FRAME_PRIORITY, MAX_FRAME_DT_S } from "@/config/scene";

import type { PlayerSim } from "../character/playerSim";
import { useReducedMotion } from "../core/useReducedMotion";
import { stepRides, type SquareLife } from "../life/squareLife";
import type { DistrictState } from "../world/districtState";
import { applyRidePose, forgetDrawnPose } from "./applyPose";
import { RIDE_ORDER, type RideRuntime } from "./rideRuntime";

export interface RideDriverProps {
  life: SquareLife;
  sim: PlayerSim;
  /** The districts built so far: the rides stand in the fun fair, built after the square. */
  districts: DistrictState;
  /** The square is on the screen (a room pauses it). */
  active: boolean;
}

/** What the scene calls the pieces of each ride that the driver moves. */
const PIECES: Record<RideId, { pivot: string; instances: string | null }> = {
  wheel: { pivot: LUNAPARK_NAMES.pivot.wheel, instances: LUNAPARK_NAMES.cabins },
  carousel: { pivot: LUNAPARK_NAMES.pivot.carousel, instances: LUNAPARK_NAMES.horses },
  ship: { pivot: LUNAPARK_NAMES.pivot.ship, instances: null },
};

function setPieces(
  runtime: RideRuntime,
  pivot: Object3D | null,
  instances: InstancedMesh | null,
): void {
  runtime.pivot = pivot;
  runtime.instances = instances;
  forgetDrawnPose(runtime);
}

/** Finds the pivot and the instances of every ride in the fun fair (they are null while it is not built). */
function resolvePieces(life: SquareLife, districts: DistrictState): void {
  const group = districts.groups.get("lunapark");
  for (const id of RIDE_ORDER) {
    const runtime = life.rides[id];
    const names = PIECES[id];
    const pivot = group?.getObjectByName(names.pivot) ?? null;
    const found = names.instances ? (group?.getObjectByName(names.instances) ?? null) : null;
    setPieces(runtime, pivot, found instanceof InstancedMesh ? found : null);
  }
}

function releasePieces(life: SquareLife): void {
  for (const id of RIDE_ORDER) setPieces(life.rides[id], null, null);
}

/**
 * The rides of the fun fair (stage 12F, docs/adr/0020, "Ek: binilen aletler"): every frame it steps
 * each ride as the character's activity asks (`stepRides`) and writes where it has got to into the
 * scene (the pivots, the cabins and the horses), before the activity seats the rider on it
 * (`FRAME_PRIORITY.rides`). Empty, the wheel and the carousel turn slowly and the ship rests; under
 * reduced motion nothing moves. The fun fair is built after the square and hidden from afar, so the
 * pieces are found again when the districts change. Nothing is allocated per frame.
 */
export function RideDriver({ life, sim, districts, active }: RideDriverProps) {
  const reducedMotion = useReducedMotion();
  const seenRevision = useRef(-1);

  useEffect(() => {
    seenRevision.current = -1;
    return () => releasePieces(life);
  }, [life]);

  useFrame((_, delta) => {
    // The fun fair was built or torn down (or the world rebuilt): find the pieces again.
    if (seenRevision.current !== districts.revision) {
      seenRevision.current = districts.revision;
      resolvePieces(life, districts);
    }
    if (!active) return;
    stepRides(sim, life, Math.min(delta, MAX_FRAME_DT_S), reducedMotion);
    // Written even while the fun fair is hidden from afar (a few dozen matrices): its visibility is
    // set later in the frame, so a hidden-frame skip would show a stale pose on the frame it reappears.
    for (let index = 0; index < RIDE_ORDER.length; index += 1) {
      const id = RIDE_ORDER[index];
      if (id !== undefined) applyRidePose(life.rides[id]);
    }
  }, FRAME_PRIORITY.rides);

  return null;
}
