import { useFrame } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import type { Group, Object3D } from "three";

import { FRAME_PRIORITY, MAX_FRAME_DT_S } from "@/config/scene";
import { HOUSES, mapHouses, type HouseId } from "@/config/routes";
import { WORLD_HOUSES } from "@/config/world";
import { useNavigationStore } from "@/store/navigation";

import { houseGroupName } from "../builders/contract";
import type { PlayerSim } from "../character/playerSim";
import { getProbe } from "../core/probe";
import { useReducedMotion } from "../core/useReducedMotion";
import { doorAngleRad, easeOpening, exitDoorSnap, isDoorOpen, wantsDoorOpen } from "./doorMotion";

/** How far each door is open (0 = shut, 1 = wide open); shared with `DoorLight`. */
export type DoorOpenings = Record<HouseId, number>;

export function createDoorOpenings(): DoorOpenings {
  return mapHouses(() => 0);
}

const DOOR_PIVOT_NAME = "door-pivot";

/** The openings are one plain per-frame object owned by Experience, like the player (not React state). */
function writeOpening(openings: DoorOpenings, id: HouseId, value: number): void {
  openings[id] = value;
}

/**
 * Swings each door open as the character walks up to the house it chose, and shut again when it
 * goes elsewhere. When the door of the target house is open the machine moves on to "entering".
 * Only the pivot of a door that is actually moving is touched; a settled door costs one comparison.
 */
export function DoorController({
  world,
  sim,
  openings,
}: {
  world: Group;
  sim: PlayerSim;
  openings: DoorOpenings;
}) {
  const reducedMotion = useReducedMotion();
  const pivots = useRef<Partial<Record<HouseId, Object3D>>>({});

  useEffect(() => {
    const found: Partial<Record<HouseId, Object3D>> = {};
    for (const house of HOUSES) {
      const pivot = world
        .getObjectByName(houseGroupName(house.id))
        ?.getObjectByName(DOOR_PIVOT_NAME);
      if (pivot) found[house.id] = pivot;
    }
    pivots.current = found;
    // A rebuilt world has fresh, shut doors: put each at the opening it should have.
    for (const house of HOUSES) {
      const pivot = found[house.id];
      if (pivot) pivot.rotation.y = doorAngleRad(openings[house.id]);
    }
  }, [world, openings]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, MAX_FRAME_DT_S);
    const navigation = useNavigationStore.getState();
    const probe = getProbe();
    for (const house of HOUSES) {
      const { doorPoint } = WORLD_HOUSES[house.id];
      const distance = Math.hypot(sim.follower.x - doorPoint.x, sim.follower.z - doorPoint.z);
      const target = wantsDoorOpen(navigation, house.id, distance) ? 1 : 0;
      const before = openings[house.id];
      // Under the light, waiting for the scene: no easing, the doors are as the reveal needs them.
      const snap = exitDoorSnap(navigation, house.id);
      if (before === target && snap === null) continue;
      const after = snap ?? easeOpening(before, target, dt, reducedMotion);
      if (after === before) continue;
      // `openings` is a plain per-frame object owned by Experience (like the player), not React state.
      writeOpening(openings, house.id, after);
      probe.doorOpen[house.id] = after;
      const pivot = pivots.current[house.id];
      if (pivot) pivot.rotation.y = doorAngleRad(after);
    }
    const { phase, targetHouseId } = navigation;
    if (
      phase === "approachingDoor" &&
      targetHouseId !== null &&
      isDoorOpen(openings[targetHouseId])
    ) {
      navigation.dispatch({
        type: "DOOR_OPENED",
        atMs: performance.now(),
        reduced: reducedMotion,
      });
    }
  }, FRAME_PRIORITY.body);

  return null;
}
