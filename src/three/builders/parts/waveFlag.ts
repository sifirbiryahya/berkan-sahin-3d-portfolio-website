import type { BufferGeometry } from "three";

import { FLAG_WAVE } from "@/config/flora";

import { flipWinding, place, quadGeometry } from "@/three/geometry/shapes";
import { paint } from "@/three/geometry/attributes";

/**
 * A flag cloth that can wave. The cloth hangs from a pole at x = 0 and flies towards +x, in the
 * plane z = 0. Every vertex carries two numbers in its UV: `u` is the distance from the pole as a
 * share of the width (0 at the pole, 1 at the free edge: the wave grows with it) and `v` a phase
 * offset, so one mesh can hold many flags that do not wave in step. `flagOffset` turns them into
 * the sideways (z) offset; the builders bake it for a still flag, the scene animates it.
 */

/** Sideways offset of a cloth point: `amplitude` metres at the free edge, at `time` seconds. */
export function flagOffset(amplitude: number, u: number, phase: number, time: number): number {
  return (
    amplitude * u * Math.sin(u * FLAG_WAVE.waves * Math.PI * 2 - time * FLAG_WAVE.speed + phase)
  );
}

export interface FlagCloth {
  width: number;
  height: number;
  segments: { width: number; height: number };
  color: string;
  /** Wave height at the free edge, metres. */
  amplitude: number;
  /** Phase offset of this flag (radians). */
  phase: number;
  /** The corner of the cloth next to the pole, at the top: where the cloth is placed. */
  at: { x: number; y: number; z: number };
  /** Turn about the vertical axis in radians (the wind direction). */
  yaw?: number;
}

/** Front and back geometry of a cloth (both painted, both carrying `u` and `phase` in the UV). */
export function flagClothParts(flag: FlagCloth, time = 0): BufferGeometry[] {
  const cloth = quadGeometry(flag.width, flag.height, flag.segments.width, flag.segments.height);
  const position = cloth.getAttribute("position");
  const uv = cloth.getAttribute("uv");
  for (let i = 0; i < position.count; i += 1) {
    const u = position.getX(i) / flag.width + 1 / 2;
    uv.setXY(i, u, flag.phase);
    position.setXYZ(
      i,
      position.getX(i) + flag.width / 2,
      position.getY(i) - flag.height / 2,
      flagOffset(flag.amplitude, u, flag.phase, time),
    );
  }
  cloth.computeVertexNormals();
  paint(cloth, flag.color);
  const back = flipWinding(cloth.clone());
  for (const part of [cloth, back]) {
    place(part, { position: flag.at, rotation: { x: 0, y: flag.yaw ?? 0, z: 0 } });
  }
  return [cloth, back];
}

/** The anchor z of every vertex of a prepared flag mesh (the baked wave taken out). */
const ANCHORS = new WeakMap<BufferGeometry, Float32Array>();

/** Remember the anchor z of every vertex (the baked wave removed), so `updateFlagWave` can move them. */
export function prepareFlagWave(geometry: BufferGeometry, amplitude: number): void {
  const position = geometry.getAttribute("position");
  const uv = geometry.getAttribute("uv");
  const anchors = new Float32Array(position.count);
  for (let i = 0; i < position.count; i += 1) {
    anchors[i] = position.getZ(i) - flagOffset(amplitude, uv.getX(i), uv.getY(i), 0);
  }
  ANCHORS.set(geometry, anchors);
}

/**
 * Re-evaluate the wave of a merged flag mesh (prepared with `prepareFlagWave`): z of every vertex
 * from its UV. Only for flags with yaw 0 (they fly along +x), so only z changes. No allocation.
 */
export function updateFlagWave(geometry: BufferGeometry, amplitude: number, time: number): void {
  const anchors = ANCHORS.get(geometry);
  if (!anchors) return;
  const position = geometry.getAttribute("position");
  const uv = geometry.getAttribute("uv");
  for (let i = 0; i < position.count; i += 1) {
    position.setZ(i, (anchors[i] ?? 0) + flagOffset(amplitude, uv.getX(i), uv.getY(i), time));
  }
  position.needsUpdate = true;
}
