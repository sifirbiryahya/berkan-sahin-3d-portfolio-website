import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { PerspectiveCamera } from "three";

import {
  ROOM_FPS,
  ROOM_INTERACTION,
  roomWalkArea,
  type RoomPose,
  type WalkableRoom,
} from "@/config/interiorRooms";
import { FRAME_PRIORITY } from "@/config/scene";
import type { RoomZoneId } from "@/config/interiorRooms";
import { useRoomStore, type RoomWalkTarget } from "@/store/room";

import {
  moveOrPlace,
  placePlayer,
  stopPlayer,
  turnPlayerTo,
  walkStraight,
  type PlayerSim,
} from "../character/playerSim";
import { useReducedMotion } from "../core/useReducedMotion";
import type { NavGrid } from "../navigation/grid";
import { readingPose } from "./readingPose";
import { zoneAt } from "./zone";

/** The view a walk to the projection has to fit the CV into: the camera's aspect and lens. */
interface View {
  aspect: number;
  fovDeg: number;
}

function poseOf(room: WalkableRoom, target: RoomWalkTarget, view: View): RoomPose | null {
  if (target === "exit") return room.exit.approach;
  if (target === "spawn") return room.spawn;
  if (room.screen === null) return null;
  return readingPose(room.screen, view.aspect, view.fovDeg, ROOM_FPS.reading, roomWalkArea());
}

/**
 * Connects the room machine (`store/room`) to the character, the way `NavigationBridge` does on
 * the square:
 *
 * - on arrival the character walks in from the threshold (it is placed at once under reduced
 *   motion);
 * - a walk the page asks for (the toolbar: to the screen, to the way out) is planned here, and at
 *   its end the character turns to face what it walked to;
 * - the machine is told when the character starts and stops walking, and which zone it stands in
 *   (only while it stands: walking through a zone offers nothing);
 * - the walk stops when the way out is taken.
 */
export function RoomBridge({
  sim,
  room,
  grid,
}: {
  sim: PlayerSim;
  room: WalkableRoom;
  grid: NavGrid;
}) {
  const reducedMotion = useReducedMotion();
  const getState = useThree((state) => state.get);
  const walking = useRef(false);
  const zone = useRef<RoomZoneId | null>(null);
  /**
   * The place a requested walk goes to and the heading to take there (degrees), or null. The turn
   * is only made if the walk really ends there: a click on the floor made on the way replaces the
   * walk, and the character must not turn to the screen wherever that one ends.
   */
  const faceAfter = useRef<RoomPose | null>(null);
  const entered = useRef(false);

  // The walk in from the threshold, once (an effect that re-runs must not send it back there), and
  // the turn to what the room is about at its end (the view goes along: the projection).
  useEffect(() => {
    if (entered.current) return;
    entered.current = true;
    if (reducedMotion) {
      placePlayer(sim, room.spawn, room.spawn.yawDeg);
    } else {
      walkStraight(sim, room.spawn);
      faceAfter.current = room.spawn;
    }
  }, [sim, room, reducedMotion]);

  useEffect(() => {
    return useRoomStore.subscribe((state, previous) => {
      const request = state.request;
      if (request !== null && request.id !== previous.request?.id) {
        const { camera } = getState();
        // The room camera's aspect is that of the part of the canvas the view fills.
        const view =
          camera instanceof PerspectiveCamera
            ? { aspect: camera.aspect, fovDeg: camera.fov }
            : { aspect: 1, fovDeg: ROOM_FPS.fovDeg };
        const pose = poseOf(room, request.target, view);
        if (pose !== null && moveOrPlace(sim, grid, pose, reducedMotion)) {
          // A placed character (reduced motion) already faces the way it would have walked.
          faceAfter.current = pose;
        }
      }
      if (state.leaving && !previous.leaving) {
        faceAfter.current = null;
        if (sim.follower.moving) stopPlayer(sim);
      }
    });
  }, [sim, room, grid, reducedMotion, getState]);

  // The machine forgets the walk and the zone when the room closes: so does this side.
  useEffect(
    () => () => {
      const { dispatch } = useRoomStore.getState();
      dispatch({ type: "WALK_ENDED" });
      dispatch({ type: "ZONE_CHANGED", zone: null });
    },
    [],
  );

  // After the character moved this frame.
  useFrame(() => {
    const { dispatch } = useRoomStore.getState();
    const { follower } = sim;
    if (follower.moving !== walking.current) {
      walking.current = follower.moving;
      dispatch({ type: follower.moving ? "WALK_STARTED" : "WALK_ENDED" });
      if (!follower.moving && faceAfter.current !== null) {
        const goal = faceAfter.current;
        faceAfter.current = null;
        const arrived =
          Math.hypot(follower.x - goal.x, follower.z - goal.z) <= ROOM_INTERACTION.arriveTurnM;
        if (arrived) turnPlayerTo(sim, goal.yawDeg);
      }
    }
    const now = follower.moving
      ? null
      : zoneAt(room, follower.x, follower.z, zone.current, ROOM_INTERACTION.zoneHysteresisM);
    if (now !== zone.current) {
      zone.current = now;
      dispatch({ type: "ZONE_CHANGED", zone: now });
    }
  }, FRAME_PRIORITY.body);

  return null;
}
