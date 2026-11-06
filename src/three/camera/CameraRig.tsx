import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";

import { CAMERA } from "@/config/camera";
import { WALK_BOUNDS } from "@/config/navigation";
import { FRAME_PRIORITY, MAX_FRAME_DT_S } from "@/config/scene";
import type { Vec3 } from "@/lib/geometry";

import { getProbe, publishZoom, type SceneProbe } from "../core/probe";
import type { PlayerSim } from "../character/playerSim";
import { useReducedMotion } from "../core/useReducedMotion";
import { DOLLY_GOALS, type TransitionState } from "../transition/state";
import {
  applyDolly,
  clampFollowTarget,
  damp,
  wheelPixels,
  writeRigPose,
  zoomDistance,
  type RigPose,
} from "./rigMath";

// Module-level temporaries: nothing is allocated per frame.
const pose: RigPose = {
  position: { x: 0, y: 0, z: 0 },
  lookAt: { x: 0, y: 0, z: 0 },
};
const clamped = { x: 0, z: 0 };
const focus: Vec3 = { x: 0, y: 0, z: 0 };

/**
 * The follow camera: a fixed angle behind and above the character, a wheel zoom between limits and
 * smoothing that does not depend on the frame rate. The point it follows is the character's
 * position, kept inside the walkable bounds and smoothed once (position and zoom, then the pose is
 * computed from them directly; smoothing the finished pose again would only add lag). Under reduced
 * motion it follows rigidly instead of smoothing.
 *
 * It runs after the character's frame callback (`FRAME_PRIORITY`), so it always sees this frame's
 * position: without that the camera would trail by one frame and jitter while walking.
 */
export function CameraRig({ sim, transition }: { sim: PlayerSim; transition: TransitionState }) {
  const gl = useThree((state) => state.gl);
  const reducedMotion = useReducedMotion();
  const zoomGoal = useRef<number>(CAMERA.distance.default);
  const zoom = useRef<number>(CAMERA.distance.default);
  const followX = useRef(sim.follower.x);
  const followZ = useRef(sim.follower.z);
  const wheelCarry = useRef(0);
  const placed = useRef(false);
  const placeVersion = useRef(sim.placeVersion);
  const probe = useRef<SceneProbe | null>(null);

  useEffect(() => {
    probe.current = getProbe();
    const canvas = gl.domElement;
    const onWheel = (event: WheelEvent) => {
      // Ctrl + wheel (and a trackpad pinch) is the browser's page zoom: leave it alone.
      if (event.ctrlKey) return;
      event.preventDefault();
      // A trackpad sends many small deltas: add them up and zoom one step per notch's worth.
      wheelCarry.current += wheelPixels(event.deltaY, event.deltaMode);
      const notches = Math.trunc(wheelCarry.current / CAMERA.wheelPixelsPerNotch);
      wheelCarry.current -= notches * CAMERA.wheelPixelsPerNotch;
      if (notches !== 0) zoomGoal.current = zoomDistance(zoomGoal.current, notches);
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      canvas.removeEventListener("wheel", onWheel);
      probe.current = null;
    };
  }, [gl]);

  useFrame(({ camera, size }, delta) => {
    const dt = Math.min(delta, MAX_FRAME_DT_S);
    // The character jumped (back at a door, or a skipped walk): the camera goes with it at once.
    const jumped = placeVersion.current !== sim.placeVersion;
    placeVersion.current = sim.placeVersion;
    const snap = reducedMotion || !placed.current;
    zoom.current = snap
      ? zoomGoal.current
      : damp(zoom.current, zoomGoal.current, CAMERA.smoothing.zoom, dt);

    clampFollowTarget(sim.follower, WALK_BOUNDS, CAMERA.followBoundsInsetM, clamped);
    if (snap || jumped) {
      followX.current = clamped.x;
      followZ.current = clamped.z;
      placed.current = true;
    } else {
      followX.current = damp(followX.current, clamped.x, CAMERA.smoothing.follow, dt);
      followZ.current = damp(followZ.current, clamped.z, CAMERA.smoothing.follow, dt);
    }

    focus.x = followX.current;
    focus.z = followZ.current;
    writeRigPose(focus, zoom.current, size.width / size.height, pose);
    // The door transition: swing in towards the door of the house being entered or left.
    if (transition.dolly > 0 && transition.houseId !== null) {
      applyDolly(pose, transition.dolly, DOLLY_GOALS[transition.houseId]);
    }
    camera.position.set(pose.position.x, pose.position.y, pose.position.z);
    camera.lookAt(pose.lookAt.x, pose.lookAt.y, pose.lookAt.z);
    if (probe.current) publishZoom(probe.current, zoom.current);
  }, FRAME_PRIORITY.camera);

  return null;
}
