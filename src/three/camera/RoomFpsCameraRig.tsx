import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { PerspectiveCamera, Vector3 } from "three";

import { CAMERA } from "@/config/camera";
import { ROOM_FPS, type WalkableRoom } from "@/config/interiorRooms";
import { ROOM_SCREEN } from "@/config/roomScreen";
import { ROOM_SHELL } from "@/config/rooms";
import { FRAME_PRIORITY, MAX_FRAME_DT_S } from "@/config/scene";
import { radToDeg, type Vec3 } from "@/lib/geometry";
import { useRoomStore } from "@/store/room";

import { wallPoint, wallU } from "../builders/roomLayout";
import type { PlayerSim } from "../character/playerSim";
import { getProbe, ROOM_SAMPLE_NAMES, type RoomSampleName } from "../core/probe";
import { useReducedMotion } from "../core/useReducedMotion";
import { writeScreen } from "../labels/projectLabel";
import { lookDirection, placeLook, stepAutoLook, type RoomLook } from "./fpsMath";
import { viewFrame, type ViewFrame } from "./roomRigMath";

// Module-level temporaries: nothing is allocated per frame.
const frameOut: ViewFrame = { width: 0, height: 0, offsetX: 0, offsetY: 0 };
const projected = new Vector3();
const pixel = { x: 0, y: 0 };

/** Where the probe's sample points of a room are, in the room. */
function samplePoints(room: WalkableRoom): Record<RoomSampleName, Vec3 | null> {
  const { screen } = room;
  return {
    floor: { x: room.sample.x, y: 0, z: room.sample.z },
    exit: { x: room.exit.approach.x, y: 0, z: room.exit.approach.z },
    screen:
      screen === null
        ? null
        : wallPoint(
            ROOM_SHELL,
            screen.wall,
            wallU(ROOM_SHELL, screen.wall, screen.at),
            screen.y,
            ROOM_SCREEN.surfaceOutM,
          ),
  };
}

/**
 * The camera of a walkable room (docs/adr/0014): the visitor's own eyes, at eye height over where
 * the (hidden) character stands, looking where `look` says. The keys and the drag turn `look`
 * (`RoomKeyboardInput`, `RoomPointerInput`); here only a walk along a route turns it, easing the
 * view to the way the character goes and then to the heading it turns to at the end. A placement
 * (reduced motion, a jump) snaps the view to the character's heading at once.
 *
 * The field of view and the near plane are the room's while it is shown and the square's again
 * after. As before (docs/adr/0013) the view is centred in the part of the canvas the page's menu
 * leaves free, with the camera's view offset; on unmount the camera gets its plain projection back.
 */
export function RoomFpsCameraRig({
  sim,
  room,
  look,
}: {
  sim: PlayerSim;
  room: WalkableRoom;
  look: RoomLook;
}) {
  const reducedMotion = useReducedMotion();
  const getState = useThree((state) => state.get);
  const samples = useMemo(() => samplePoints(room), [room]);
  const placeVersion = useRef(sim.placeVersion);

  // The room's lens while it is shown; the square's (and its plain projection) after.
  useEffect(() => {
    const probe = getProbe();
    const { camera } = getState();
    if (camera instanceof PerspectiveCamera) {
      camera.fov = ROOM_FPS.fovDeg;
      camera.near = ROOM_FPS.nearM;
      camera.far = ROOM_FPS.farM;
      camera.updateProjectionMatrix();
    }
    return () => {
      const { camera: current, size } = getState();
      if (current instanceof PerspectiveCamera) {
        current.clearViewOffset();
        current.fov = CAMERA.fovDeg;
        current.near = CAMERA.near;
        current.far = CAMERA.far;
        if (size.height > 0) current.aspect = size.width / size.height;
        current.updateProjectionMatrix();
      }
      for (const name of ROOM_SAMPLE_NAMES) probe.roomScreen[name].visible = false;
    };
  }, [getState]);

  useFrame(({ camera, size }, delta) => {
    if (!(camera instanceof PerspectiveCamera) || size.width <= 0 || size.height <= 0) return;
    const dt = Math.min(delta, MAX_FRAME_DT_S);

    // The frame the view is centred in: the canvas less what the page's menu covers.
    const frame = viewFrame(
      size.width,
      size.height,
      useRoomStore.getState().insets,
      ROOM_FPS.minFrameShare,
      frameOut,
    );
    const { view } = camera;
    // R3F resets the aspect to the canvas' own on a pixel-ratio change alone (a quality step, a
    // move to another monitor) without touching the view offset: the aspect is checked as well.
    const stale =
      view === null ||
      !view.enabled ||
      camera.aspect !== frame.width / frame.height ||
      view.fullWidth !== frame.width ||
      view.fullHeight !== frame.height ||
      view.offsetX !== frame.offsetX ||
      view.offsetY !== frame.offsetY ||
      view.width !== size.width ||
      view.height !== size.height;
    if (stale) {
      // Also sets the aspect to the frame's and rebuilds the projection.
      camera.setViewOffset(
        frame.width,
        frame.height,
        frame.offsetX,
        frame.offsetY,
        size.width,
        size.height,
      );
    }

    const { follower } = sim;
    if (sim.placeVersion !== placeVersion.current) {
      // Put somewhere new (reduced motion, a jump): the view faces the way the character does.
      placeVersion.current = sim.placeVersion;
      placeLook(look, follower.yaw);
    } else {
      // A route walk, or the turn at the end of one: the view goes along.
      stepAutoLook(look, follower, sim.turnTo, sim.moveVersion, reducedMotion, ROOM_FPS, dt);
    }

    const direction = lookDirection(look);
    camera.position.set(follower.x, ROOM_FPS.eyeHeightM, follower.z);
    camera.lookAt(
      follower.x + direction.x,
      ROOM_FPS.eyeHeightM + direction.y,
      follower.z + direction.z,
    );

    // The probe: where the view looks, and where a test can click (this frame's matrices).
    const probe = getProbe();
    probe.roomLook.yawDeg = radToDeg(look.yaw);
    probe.roomLook.pitchDeg = radToDeg(look.pitch);
    camera.updateMatrixWorld();
    for (const name of ROOM_SAMPLE_NAMES) {
      const point = samples[name];
      const out = probe.roomScreen[name];
      if (point === null) {
        out.visible = false;
        continue;
      }
      projected.set(point.x, point.y, point.z).project(camera);
      writeScreen(projected, size, pixel);
      out.x = pixel.x;
      out.y = pixel.y;
      out.visible = Math.abs(projected.x) <= 1 && Math.abs(projected.y) <= 1 && projected.z < 1;
    }
  }, FRAME_PRIORITY.camera);

  return null;
}
