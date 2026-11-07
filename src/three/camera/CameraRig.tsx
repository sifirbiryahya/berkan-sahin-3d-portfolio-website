import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";

import { CAMERA } from "@/config/camera";
import { WALK_BOUNDS } from "@/config/navigation";
import { FRAME_PRIORITY, MAX_FRAME_DT_S } from "@/config/scene";
import type { Vec3 } from "@/lib/geometry";

import { getProbe, publishFraming, publishZoom, type SceneProbe } from "../core/probe";
import type { PlayerSim } from "../character/playerSim";
import { useReducedMotion } from "../core/useReducedMotion";
import { isTouchLike } from "../input/tap";
import { DOLLY_GOALS, type TransitionState } from "../transition/state";
import { fitScaleForAspect } from "./framing";
import {
  applyDolly,
  aspectOrPrevious,
  clampFollowTarget,
  damp,
  writeRigPose,
  type RigPose,
} from "./rigMath";
import { ZoomControl } from "./zoomControl";

// Module-level temporaries: nothing is allocated per frame.
const pose: RigPose = {
  position: { x: 0, y: 0, z: 0 },
  lookAt: { x: 0, y: 0, z: 0 },
};
const clamped = { x: 0, z: 0 };
const focus: Vec3 = { x: 0, y: 0, z: 0 };

/**
 * The follow camera: a fixed angle behind and above the character, a zoom (wheel or pinch) between
 * limits and smoothing that does not depend on the frame rate. The point it follows is the
 * character's position, kept inside the walkable bounds and smoothed once (position, zoom and the
 * screen's aspect ratio, then the pose is computed from them directly; smoothing the finished pose
 * again would only add lag). Under reduced motion it follows rigidly instead of smoothing.
 *
 * The orbit distance is the zoom times the fit scale of the screen (`framing.ts`): a tall phone
 * screen sees little sideways, so the camera backs off until all four houses are in the picture.
 * The aspect is smoothed too, so turning a phone between portrait and landscape glides.
 *
 * It runs after the character's frame callback (`FRAME_PRIORITY`), so it always sees this frame's
 * position: without that the camera would trail by one frame and jitter while walking.
 */
export function CameraRig({ sim, transition }: { sim: PlayerSim; transition: TransitionState }) {
  const gl = useThree((state) => state.gl);
  const reducedMotion = useReducedMotion();
  // The zoom goal lives here for the wheel and the pinch alike (one state, one set of limits).
  const [control] = useState(() => new ZoomControl());
  const zoom = useRef<number>(CAMERA.distance.default);
  const aspect = useRef(CAMERA.referenceAspect);
  const followX = useRef(sim.follower.x);
  const followZ = useRef(sim.follower.z);
  const placed = useRef(false);
  const placeVersion = useRef(sim.placeVersion);
  const probe = useRef<SceneProbe | null>(null);

  useEffect(() => {
    probe.current = getProbe();
    const canvas = gl.domElement;
    const controller = new AbortController();
    const { signal } = controller;
    canvas.addEventListener(
      "wheel",
      (event: WheelEvent) => {
        // Ctrl + wheel (and a trackpad pinch) is the browser's page zoom: leave it alone.
        if (event.ctrlKey) return;
        event.preventDefault();
        control.wheel(event.deltaY, event.deltaMode);
      },
      { passive: false, signal },
    );
    // Two fingers pinch. (The mouse does not take part; PointerInput handles taps and clicks.)
    canvas.addEventListener(
      "pointerdown",
      (event: PointerEvent) => {
        if (isTouchLike(event.pointerType))
          control.pointerDown(event.pointerId, event.clientX, event.clientY, event.isPrimary);
      },
      { signal },
    );
    canvas.addEventListener(
      "pointermove",
      (event: PointerEvent) => {
        if (isTouchLike(event.pointerType))
          control.pointerMove(event.pointerId, event.clientX, event.clientY);
      },
      { signal },
    );
    const lift = (event: PointerEvent) => control.pointerUp(event.pointerId);
    canvas.addEventListener("pointerup", lift, { signal });
    canvas.addEventListener("pointercancel", lift, { signal });
    // The window lost the fingers (a tab switch, a system gesture): no pinch survives that.
    const forgetFingers = () => control.reset();
    window.addEventListener("blur", forgetFingers, { signal });
    document.addEventListener("visibilitychange", forgetFingers, { signal });
    return () => {
      controller.abort();
      control.reset();
      probe.current = null;
    };
  }, [gl, control]);

  useFrame(({ camera, size }, delta) => {
    const dt = Math.min(delta, MAX_FRAME_DT_S);
    // The character jumped (back at a door, or a skipped walk): the camera goes with it at once.
    const jumped = placeVersion.current !== sim.placeVersion;
    placeVersion.current = sim.placeVersion;
    const snap = reducedMotion || !placed.current;
    zoom.current = snap
      ? control.goal
      : damp(zoom.current, control.goal, CAMERA.smoothing.zoom, dt);
    // A collapsed canvas (0 x 0) keeps the last good aspect: dividing by it would poison the rig.
    const screenAspect = aspectOrPrevious(size.width, size.height, aspect.current);
    aspect.current = snap
      ? screenAspect
      : damp(aspect.current, screenAspect, CAMERA.smoothing.aspect, dt);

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
    const fitScale = fitScaleForAspect(aspect.current);
    writeRigPose(focus, zoom.current, aspect.current, pose, fitScale);
    // The door transition: swing in towards the door of the house being entered or left.
    if (transition.dolly > 0 && transition.houseId !== null) {
      applyDolly(pose, transition.dolly, DOLLY_GOALS[transition.houseId]);
    }
    camera.position.set(pose.position.x, pose.position.y, pose.position.z);
    camera.lookAt(pose.lookAt.x, pose.lookAt.y, pose.lookAt.z);
    if (probe.current) {
      publishZoom(probe.current, zoom.current);
      publishFraming(probe.current, aspect.current, fitScale, zoom.current * fitScale);
    }
  }, FRAME_PRIORITY.camera);

  return null;
}
