import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  Mesh,
  MeshBasicMaterial,
} from "three";

import { BOAT_WAKE } from "@/config/pier/boat";
import { FRAME_PRIORITY, MAX_FRAME_DT_S } from "@/config/scene";
import { SEA_LEVEL } from "@/config/world";

import type { BoatRuntime } from "./vehicleRuntime";
import { ageTrail, pushTrail, ribbonIndices, writeRibbon, type RibbonStyle } from "./wakeTrail";

const POSITION_COMPONENTS = 3;
const COLOR_COMPONENTS = 4;
const VERTICES_PER_POINT = 2;
const OPAQUE = 1;

interface WakeMesh {
  mesh: Mesh;
  geometry: BufferGeometry;
  material: MeshBasicMaterial;
  positions: BufferAttribute;
  colors: BufferAttribute;
  /** The arrays of the two attributes, typed (an attribute's own `array` is not). */
  positionArray: Float32Array;
  colorArray: Float32Array;
}

/** The wake's ribbon: every array preallocated for `BOAT_WAKE.capacity` points, filled each frame. */
function createWakeMesh(): WakeMesh {
  const { capacity, color } = BOAT_WAKE;
  const vertices = capacity * VERTICES_PER_POINT;
  const geometry = new BufferGeometry();
  const positionArray = new Float32Array(vertices * POSITION_COMPONENTS);
  const colorArray = new Float32Array(vertices * COLOR_COMPONENTS);
  const positions = new BufferAttribute(positionArray, POSITION_COMPONENTS);
  const colors = new BufferAttribute(colorArray, COLOR_COMPONENTS);
  positions.setUsage(DynamicDrawUsage);
  colors.setUsage(DynamicDrawUsage);
  const tint = new Color(color);
  for (let i = 0; i < vertices; i += 1) colors.setXYZW(i, tint.r, tint.g, tint.b, 0);
  geometry.setAttribute("position", positions);
  geometry.setAttribute("color", colors);
  geometry.setIndex(new BufferAttribute(ribbonIndices(capacity), 1));
  geometry.setDrawRange(0, 0);
  const material = new MeshBasicMaterial({
    name: "wake",
    vertexColors: true,
    transparent: true,
    opacity: OPAQUE,
    depthWrite: false,
    side: DoubleSide,
  });
  const mesh = new Mesh(geometry, material);
  mesh.name = "pier:wake";
  // The ribbon moves every frame and its bounds are never recomputed.
  mesh.frustumCulled = false;
  mesh.visible = false;
  return { mesh, geometry, material, positions, colors, positionArray, colorArray };
}

const STYLE: RibbonStyle = {
  lifeS: BOAT_WAKE.lifeS,
  widthStartM: BOAT_WAKE.widthStartM,
  widthEndM: BOAT_WAKE.widthEndM,
  alpha: BOAT_WAKE.alpha,
  y: SEA_LEVEL + BOAT_WAKE.liftM,
};

/** One frame of the wake: the trail grows behind a fast boat, ages, and is written into the ribbon. */
function stepWake(wake: WakeMesh, boat: BoatRuntime, dt: number): void {
  const { state, trail } = boat;
  const { mesh } = wake;
  if (state.speed >= BOAT_WAKE.minSpeedMps) {
    pushTrail(
      trail,
      state.x - Math.sin(state.yaw) * BOAT_WAKE.sternOffsetM,
      state.z - Math.cos(state.yaw) * BOAT_WAKE.sternOffsetM,
      BOAT_WAKE.spacingM,
    );
  }
  ageTrail(trail, dt, BOAT_WAKE.lifeS);
  mesh.visible = trail.count >= 2;
  if (!mesh.visible) return;
  const indices = writeRibbon(trail, wake.positionArray, wake.colorArray, STYLE);
  wake.positions.needsUpdate = true;
  wake.colors.needsUpdate = true;
  wake.geometry.setDrawRange(0, indices);
}

/**
 * The wake behind the motor boat (stage 12E): a ribbon of foam over the water (one draw call, only
 * while there is one: the boat is faster than `BOAT_WAKE.minSpeedMps`, and while the last points of
 * the trail fade out). The trail is a preallocated ring buffer; each frame it is aged and written
 * into the ribbon's arrays, so nothing is allocated per frame. Shown under reduced motion too (it
 * is a still picture of where the boat has been, not an animation). Does nothing while `active` is
 * false (a room is shown). Freed on unmount.
 */
export function Wake({ boat, active }: { boat: BoatRuntime; active: boolean }) {
  const wake = useMemo(() => createWakeMesh(), []);

  useEffect(
    () => () => {
      wake.geometry.dispose();
      wake.material.dispose();
    },
    [wake],
  );

  useFrame((_, delta) => {
    // A room is shown: the square is out of sight, so its trail neither ages nor is written.
    if (!active) return;
    stepWake(wake, boat, Math.min(delta, MAX_FRAME_DT_S));
  }, FRAME_PRIORITY.ambient);

  return <primitive object={wake.mesh} dispose={null} />;
}
