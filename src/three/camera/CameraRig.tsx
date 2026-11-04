import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";

import { CAMERA } from "@/config/camera";
import { MAX_FRAME_DT_S } from "@/config/scene";
import { SPAWN_POINT } from "@/config/world";

import { useReducedMotion } from "../core/useReducedMotion";
import { damp, writeRigPose, zoomDistance, type RigPose } from "./rigMath";

// Module-level temporaries: nothing is allocated per frame.
const goal: RigPose = {
  position: { x: 0, y: 0, z: 0 },
  lookAt: { x: 0, y: 0, z: 0 },
};
const current: RigPose = {
  position: { x: 0, y: 0, z: 0 },
  lookAt: { x: 0, y: 0, z: 0 },
};

/**
 * The follow camera: a fixed angle behind and above the target, a wheel zoom, smoothing that does
 * not depend on the frame rate, and a snap instead of smoothing under reduced motion. The target is
 * the spawn point for now (stage 5 hooks the character in). Plain `useFrame` without a priority, so
 * R3F keeps rendering the scene itself.
 */
export function CameraRig() {
  const gl = useThree((state) => state.gl);
  const reducedMotion = useReducedMotion();
  const zoomGoal = useRef<number>(CAMERA.distance.default);
  const zoom = useRef<number>(CAMERA.distance.default);
  const placed = useRef(false);

  useEffect(() => {
    const canvas = gl.domElement;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      zoomGoal.current = zoomDistance(zoomGoal.current, Math.sign(event.deltaY));
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", onWheel);
  }, [gl]);

  useFrame(({ camera, size }, delta) => {
    const dt = Math.min(delta, MAX_FRAME_DT_S);
    const snap = reducedMotion || !placed.current;
    zoom.current = snap
      ? zoomGoal.current
      : damp(zoom.current, zoomGoal.current, CAMERA.smoothing.zoom, dt);

    writeRigPose(SPAWN_POINT, zoom.current, size.width / size.height, goal);
    if (snap) {
      Object.assign(current.position, goal.position);
      Object.assign(current.lookAt, goal.lookAt);
      placed.current = true;
    } else {
      const rate = CAMERA.smoothing.position;
      current.position.x = damp(current.position.x, goal.position.x, rate, dt);
      current.position.y = damp(current.position.y, goal.position.y, rate, dt);
      current.position.z = damp(current.position.z, goal.position.z, rate, dt);
      current.lookAt.x = damp(current.lookAt.x, goal.lookAt.x, rate, dt);
      current.lookAt.y = damp(current.lookAt.y, goal.lookAt.y, rate, dt);
      current.lookAt.z = damp(current.lookAt.z, goal.lookAt.z, rate, dt);
    }
    camera.position.set(current.position.x, current.position.y, current.position.z);
    camera.lookAt(current.lookAt.x, current.lookAt.y, current.lookAt.z);
  });

  return null;
}
