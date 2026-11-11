import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import { PerspectiveCamera, Vector3 } from "three";

import { CAMERA } from "@/config/camera";
import { ROOM_CAMERA, type WalkableRoom } from "@/config/interiorRooms";
import { ROOM_SCREEN } from "@/config/roomScreen";
import { ROOM_SHELL } from "@/config/rooms";
import { FRAME_PRIORITY, MAX_FRAME_DT_S } from "@/config/scene";
import type { Vec3 } from "@/lib/geometry";
import { useRoomStore } from "@/store/room";

import { wallFrame, wallPoint, wallU } from "../builders/roomLayout";
import type { PlayerSim } from "../character/playerSim";
import { getProbe, publishZoom, ROOM_SAMPLE_NAMES, type RoomSampleName } from "../core/probe";
import { useReducedMotion } from "../core/useReducedMotion";
import { smoothstep } from "../geometry/math";
import { writeScreen } from "../labels/projectLabel";
import { damp, type RigPose } from "./rigMath";
import {
  fitRoomDistance,
  mixPose,
  roomCorners,
  viewFrame,
  type ViewFrame,
  writeRoomRigPose,
  writeScreenFocusPose,
  zoomInShare,
} from "./roomRigMath";
import { useZoomGestures } from "./useZoomGestures";
import { ZoomControl } from "./zoomControl";

// Module-level temporaries: nothing is allocated per frame.
const pose: RigPose = {
  position: { x: 0, y: 0, z: 0 },
  lookAt: { x: 0, y: 0, z: 0 },
};
const focusPose: RigPose = {
  position: { x: 0, y: 0, z: 0 },
  lookAt: { x: 0, y: 0, z: 0 },
};
const frameOut: ViewFrame = { width: 0, height: 0, offsetX: 0, offsetY: 0 };
const follow = { x: 0, z: 0 };
/** Nearer the room view than this the reading pose changes nothing worth computing. */
const READING_EPSILON = 0.001;
const projected = new Vector3();
const pixel = { x: 0, y: 0 };

const CORNERS = roomCorners(ROOM_SHELL);

/** Where the probe's sample points of a room are, in the room. */
function samplePoints(room: WalkableRoom): Record<RoomSampleName, Vec3 | null> {
  const { screen } = room;
  return {
    floor: { x: room.sample.x, y: 0, z: room.sample.z },
    exit: { x: room.exit.approach.x, y: 0, z: room.exit.approach.z },
    screen:
      screen === null
        ? null
        : wallPoint(ROOM_SHELL, screen.wall, wallU(ROOM_SHELL, screen.wall, screen.at), screen.y),
  };
}

/**
 * The camera of a walkable room (docs/adr/0013): it looks in through the open front from above,
 * from as far as it takes to show the whole room in the part of the canvas the page's menu leaves
 * free (`roomRigMath`). The wheel and the pinch zoom in on the character, and close up the camera
 * follows the walk. Smoothing does not depend on the frame rate; under reduced motion nothing
 * glides.
 *
 * The room is centred in the free part of the canvas with the camera's view offset: the frame the
 * room is fitted to is that part, and the canvas around it shows what lies beside. On unmount the
 * camera gets its plain projection back for the square.
 */
export function RoomCameraRig({ sim, room }: { sim: PlayerSim; room: WalkableRoom }) {
  const reducedMotion = useReducedMotion();
  const getState = useThree((state) => state.get);
  // Starts with the whole room in view (the far end of the zoom range).
  const [control] = useState(() => new ZoomControl(CAMERA.distance.max));
  const zoomIn = useRef(0);
  const followX = useRef(sim.follower.x);
  const followZ = useRef(sim.follower.z);
  const placed = useRef(false);
  const fit = useRef({ aspect: 0, distance: 0 });
  /** How far the camera has come round to the projection screen: 0 = the room, 1 = reading it. */
  const reading = useRef(0);
  const samples = useMemo(() => samplePoints(room), [room]);
  // The picture on the wall, for the pose the camera reads it from.
  const picture = useMemo(() => {
    const { screen } = room;
    if (screen === null) return null;
    return {
      centre: wallPoint(
        ROOM_SHELL,
        screen.wall,
        wallU(ROOM_SHELL, screen.wall, screen.at),
        screen.y,
        ROOM_SCREEN.surfaceOutM,
      ),
      normal: wallFrame(ROOM_SHELL, screen.wall).normal,
      size: { width: screen.width, height: screen.height },
    };
  }, [room]);

  useZoomGestures(control, true);

  // Back to the plain projection when the room goes away (the square's rig takes the camera over).
  useEffect(() => {
    const probe = getProbe();
    return () => {
      const { camera, size } = getState();
      if (camera instanceof PerspectiveCamera) {
        camera.clearViewOffset();
        if (size.height > 0) camera.aspect = size.width / size.height;
        camera.updateProjectionMatrix();
      }
      for (const name of ROOM_SAMPLE_NAMES) probe.roomScreen[name].visible = false;
    };
  }, [getState]);

  useFrame(({ camera, size }, delta) => {
    if (!(camera instanceof PerspectiveCamera) || size.width <= 0 || size.height <= 0) return;
    const dt = Math.min(delta, MAX_FRAME_DT_S);

    // The frame the room is fitted to: the canvas less what the page's menu covers.
    const frame = viewFrame(
      size.width,
      size.height,
      useRoomStore.getState().insets,
      ROOM_CAMERA.minFrameShare,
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
    const aspect = frame.width / frame.height;
    if (fit.current.aspect !== aspect) {
      fit.current.aspect = aspect;
      fit.current.distance = fitRoomDistance(aspect, camera.fov, CORNERS);
    }

    const snap = reducedMotion || !placed.current;
    const goal = zoomInShare(control.goal, CAMERA.distance.min, CAMERA.distance.max);
    zoomIn.current = snap ? goal : damp(zoomIn.current, goal, ROOM_CAMERA.smoothing.zoom, dt);
    if (snap) {
      followX.current = sim.follower.x;
      followZ.current = sim.follower.z;
      placed.current = true;
    } else {
      followX.current = damp(followX.current, sim.follower.x, ROOM_CAMERA.smoothing.follow, dt);
      followZ.current = damp(followZ.current, sim.follower.z, ROOM_CAMERA.smoothing.follow, dt);
    }
    follow.x = followX.current;
    follow.z = followZ.current;

    writeRoomRigPose(follow, zoomIn.current, fit.current.distance, pose);
    // In front of the projection screen the camera comes round to read it, and goes back when the
    // character walks on (the zone is only set while it stands there).
    if (picture !== null) {
      const goal = useRoomStore.getState().zone === "screen" ? 1 : 0;
      reading.current = snap
        ? goal
        : damp(reading.current, goal, ROOM_CAMERA.screenFocus.smoothing, dt);
      if (reading.current > READING_EPSILON) {
        writeScreenFocusPose(
          picture.centre,
          picture.normal,
          picture.size,
          aspect,
          camera.fov,
          ROOM_CAMERA.screenFocus,
          focusPose,
        );
        // Ease in and out: the camera neither starts nor stops with a jerk.
        mixPose(pose, focusPose, smoothstep(0, 1, reading.current));
      }
    }
    camera.position.set(pose.position.x, pose.position.y, pose.position.z);
    camera.lookAt(pose.lookAt.x, pose.lookAt.y, pose.lookAt.z);

    // The probe: where a test can click (the camera's matrices are those of this frame).
    const probe = getProbe();
    publishZoom(probe, zoomIn.current);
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
