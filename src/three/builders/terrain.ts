import { BufferGeometry, Color, Float32BufferAttribute, Vector3 } from "three";

import { RESERVED_LAND, type GroundBox } from "@/config/districts";
import { LAND_COLORS, LAND_HILLS } from "@/config/flora";
import { GROUND } from "@/config/scenery";
import { COAST_X } from "@/config/world";

import { prepare } from "@/three/geometry/attributes";
import { clamp01, smoothstep } from "@/three/geometry/math";
import { fbm2D, valueNoise2D } from "@/three/geometry/noise";

/**
 * The shape and colour of the far land: rolling hills that grow with the distance from the plaza
 * (flat inside `LAND_HILLS.startRadius` and along the coast, so the plaza, the quay and the pick
 * plane stay exactly as they were), meadow in two tones, darker forest patches and earth paths.
 * Pure functions of (x, z): the forests and the ground cover read the same height.
 */

const COMPONENTS = 3;
const PATCH_OCTAVES = 3;
const PATCH_PERSISTENCE = 0.5;
/** Value noise sits around this level; the path is the line where it crosses it. */
const PATH_LEVEL = 0.5;

/** Distance from a ground point to a box (0 inside it). */
export function distanceToBox(box: GroundBox, x: number, z: number): number {
  const dx = Math.max(box.minX - x, 0, x - box.maxX);
  const dz = Math.max(box.minZ - z, 0, z - box.maxZ);
  return Math.hypot(dx, dz);
}

/** Distance to the nearest district or path box (docs/adr/0019), open or reserved. */
export function distanceToReservedLand(x: number, z: number): number {
  let nearest = Infinity;
  for (const box of RESERVED_LAND) nearest = Math.min(nearest, distanceToBox(box, x, z));
  return nearest;
}

/**
 * Height of the land at a ground point (0 on the near land, up to the far amplitude on the hills).
 * The districts and the paths stand on flat land: the hills rise again only beyond them.
 */
export function landHeight(x: number, z: number): number {
  const { seed, startRadius, fullRadius, wavelength, octaves, persistence, amplitude } = LAND_HILLS;
  const radius = Math.hypot(x, z);
  const onset = smoothstep(startRadius, startRadius + LAND_HILLS.onsetM, radius);
  if (onset <= 0) return 0;
  const coast = smoothstep(0, LAND_HILLS.coastFadeM, COAST_X - x);
  if (coast <= 0) return 0;
  const noise = fbm2D(seed, x / wavelength, z / wavelength, octaves, persistence);
  const { low, high } = LAND_HILLS.shape;
  const shaped = clamp01((noise - low) / (high - low));
  if (shaped <= 0) return 0;
  const flat = smoothstep(0, LAND_HILLS.districtFlattenM, distanceToReservedLand(x, z));
  if (flat <= 0) return 0;
  const reach = smoothstep(startRadius, fullRadius, radius);
  return (
    (amplitude.near + (amplitude.far - amplitude.near) * reach) * onset * coast * shaped * flat
  );
}

/** How much of the ground is bare earth path (0..1) at a point. */
export function pathAmount(x: number, z: number): number {
  const { scale, width, seed } = LAND_COLORS.path;
  const noise = fbm2D(seed, x / scale, z / scale, PATCH_OCTAVES, PATCH_PERSISTENCE);
  return 1 - smoothstep(0, width, Math.abs(noise - PATH_LEVEL));
}

/** How much of the ground is forest floor (0..1) at a point. */
export function forestAmount(x: number, z: number): number {
  const { scale, seed, forestFrom, soft } = LAND_COLORS.patch;
  const noise = fbm2D(seed, x / scale, z / scale, PATCH_OCTAVES, PATCH_PERSISTENCE);
  return smoothstep(forestFrom, forestFrom + soft, noise);
}

const meadow = new Color(LAND_COLORS.meadow);
const meadowLight = new Color(LAND_COLORS.meadowLight);
const forest = new Color(LAND_COLORS.forest);
const earth = new Color(LAND_COLORS.earth);
/** Hill tops are lit and valleys shaded: the colour moves by this around the middle of the range. */
const MID_HEIGHT_SHARE = 0.4;

/** Colour of the land at a ground point and height (written into `out`). */
export function landColor(x: number, z: number, height: number, out: Color): Color {
  const { tone, path } = LAND_COLORS;
  out.copy(meadow).lerp(meadowLight, valueNoise2D(tone.seed, x / tone.scale, z / tone.scale));
  const woods = forestAmount(x, z);
  out.lerp(forest, woods);
  const trail = pathAmount(x, z) * path.strength * (1 - woods * path.strength);
  out.lerp(earth, trail);
  const share = height / LAND_HILLS.amplitude.far;
  return out.multiplyScalar(1 + LAND_COLORS.heightShade * (share - MID_HEIGHT_SHARE));
}

/**
 * Coordinates of a grid axis from `min` to `max` that has a node at 0, with cells that start at
 * `step` metres and grow by `growth` per cell: fine near the plaza, coarse far away.
 */
export function axisStops(min: number, max: number, step: number, growth: number): number[] {
  const side = (limit: number): number[] => {
    const stops: number[] = [];
    let at = 0;
    let size = step;
    while (at < limit) {
      at = Math.min(limit, at + size);
      stops.push(at);
      size *= growth;
    }
    return stops;
  };
  const negative = side(-min)
    .map((value) => -value)
    .reverse();
  return [...negative, 0, ...side(max)];
}

/**
 * The far land: a grid of triangles under the near land (just below the cobbles), displaced by
 * `landHeight` and painted by `landColor` (both evaluated once per grid node). Upward facing,
 * smooth shaded (normals from the slope at every node).
 */
export function farLandGeometry(): BufferGeometry {
  const { far } = GROUND;
  const { nearStep, growth } = LAND_HILLS.grid;
  const xs = axisStops(far.minX, COAST_X, nearStep, growth);
  const zs = axisStops(far.minZ, far.maxZ, nearStep, growth);
  const rows = zs.length;
  const heights = xs.map((x) => zs.map((z) => landHeight(x, z)));
  const colors = xs.map((x, i) =>
    zs.map((z, j) => landColor(x, z, heights[i]?.[j] ?? 0, new Color())),
  );

  // The slope at every node (central differences, one-sided at the edges): smooth normals, so
  // the hills shade softly instead of facet by facet (docs/adr/0017).
  const height = (i: number, j: number) =>
    heights[Math.max(0, Math.min(xs.length - 1, i))]?.[Math.max(0, Math.min(rows - 1, j))] ?? 0;
  const axis = (stops: readonly number[], k: number) =>
    (stops[Math.min(stops.length - 1, k + 1)] ?? 0) - (stops[Math.max(0, k - 1)] ?? 0) || 1;
  const normalAt = (i: number, j: number, out: Vector3) =>
    out
      .set(
        -(height(i + 1, j) - height(i - 1, j)) / axis(xs, i),
        1,
        -(height(i, j + 1) - height(i, j - 1)) / axis(zs, j),
      )
      .normalize();
  const normal = new Vector3();

  const positions: number[] = [];
  const normals: number[] = [];
  const paint: number[] = [];
  const push = (i: number, j: number) => {
    positions.push(xs[i] ?? 0, far.y + (heights[i]?.[j] ?? 0), zs[j] ?? 0);
    normalAt(i, j, normal);
    normals.push(normal.x, normal.y, normal.z);
    const color = colors[i]?.[j];
    paint.push(color?.r ?? 0, color?.g ?? 0, color?.b ?? 0);
  };
  for (let i = 0; i + 1 < xs.length; i += 1) {
    for (let j = 0; j + 1 < rows; j += 1) {
      // Corners a (i, j), b (i + 1, j), c (i, j + 1), d (i + 1, j + 1); x runs east, z south.
      const flip = (i + j) % 2 === 1;
      if (flip) {
        push(i, j);
        push(i, j + 1);
        push(i + 1, j + 1);
        push(i, j);
        push(i + 1, j + 1);
        push(i + 1, j);
      } else {
        push(i, j);
        push(i, j + 1);
        push(i + 1, j);
        push(i + 1, j);
        push(i, j + 1);
        push(i + 1, j + 1);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, COMPONENTS));
  geometry.setAttribute("normal", new Float32BufferAttribute(normals, COMPONENTS));
  prepare(geometry);
  geometry.setAttribute("color", new Float32BufferAttribute(paint, COMPONENTS));
  return geometry;
}
