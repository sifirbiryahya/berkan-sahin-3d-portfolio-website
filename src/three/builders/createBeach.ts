import { Color, type BufferGeometry } from "three";

import { BEACH } from "@/config/scenery";
import { COAST_X, GROUND_Y } from "@/config/world";

import { paintBy, prepare } from "@/three/geometry/attributes";
import { trianglesGeometry } from "@/three/geometry/solid";
import type { Vec3 } from "@/lib/geometry";

/** Far below the beach: every triangle is wound to face away from it, that is up. */
const DEEP_BELOW_M = 1000;
const DEEP_BELOW: Vec3 = { x: COAST_X, y: -DEEP_BELOW_M, z: (BEACH.startZ + BEACH.endZ) / 2 };
/** Positions this close count as the same line of the mesh. */
const EPSILON = 1e-6;
/** The coast line itself: halfway between dry and wet. */
const COAST_WETNESS = 0.5;
const sand = new Color(BEACH.color);
const wet = new Color(BEACH.wetColor);
const edge = new Color(BEACH.edgeColor);

/**
 * The sand beach south of the quay (stage 12A, docs/adr/0019): a strip of sand from `widthM`
 * inland out to the coast, then a slope that runs under the water. Three bands across (the lawn
 * edge, the dry sand, the wet slope), coloured per vertex: no texture, so it merges with the far
 * land into one mesh of the flat material.
 */
export function beachGeometry(): BufferGeometry {
  const { startZ, endZ, widthM, lift, slope, edgeShare } = BEACH;
  const y = GROUND_Y + lift;
  const inland = COAST_X - widthM;
  const edgeX = inland + widthM * edgeShare;
  const seaX = COAST_X + slope.runM;
  const bottom = y - slope.depthM;
  /** Points across the beach (west to east) at one z. */
  const across = (z: number): Vec3[] => [
    { x: inland, y, z },
    { x: edgeX, y, z },
    { x: COAST_X, y, z },
    { x: seaX, y: bottom, z },
  ];
  const north = across(startZ);
  const south = across(endZ);
  const triangles: [Vec3, Vec3, Vec3][] = [];
  for (let i = 0; i + 1 < north.length; i += 1) {
    const a = north[i];
    const b = north[i + 1];
    const c = south[i];
    const d = south[i + 1];
    if (!a || !b || !c || !d) continue;
    triangles.push([a, c, b], [b, c, d]);
  }
  const geometry = prepare(trianglesGeometry(triangles, DEEP_BELOW));
  return paintBy(geometry, (position, out) => {
    if (position.x <= inland + EPSILON) out.copy(edge);
    else if (position.x < COAST_X - EPSILON) out.copy(sand);
    else if (position.y < y - EPSILON) out.copy(wet);
    else out.copy(sand).lerp(wet, COAST_WETNESS);
  });
}
