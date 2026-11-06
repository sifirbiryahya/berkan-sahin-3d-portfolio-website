import { Color, Group, type BufferGeometry } from "three";

import { MOUNTAINS } from "@/config/scenery";
import { degToRad, type Vec3 } from "@/lib/geometry";

import { paintByNormal, prepare } from "@/three/geometry/attributes";
import { MeshBatch } from "@/three/geometry/batch";
import { clamp01, smoothstep } from "@/three/geometry/math";
import { trianglesGeometry } from "@/three/geometry/solid";
import type { MaterialSet } from "@/three/materials/createMaterialSet";
import { skySunDirection } from "@/three/world/sunDirection";

import { fbm1D, ridgeHeight, snowAmount, vertexNoise, type RidgeShape } from "./mountainShape";

type Ridge = (typeof MOUNTAINS.ridges)[number];
type Triangle = [Vec3, Vec3, Vec3];

const CENTER: Vec3 = { x: 0, y: 0, z: 0 };
/** Each layer has its own noise pattern. */
const LAYER_SEED_STEP = 977;
/** Seed offset of the spur streaks (a different pattern from the ridgeline). */
const SPUR_SEED = 5003;
/** Channels of the per-vertex noise (sideways, along the arc, up and down). */
const CHANNEL = { radial: 1, tangential: 2, vertical: 3 } as const;

/** Unit vector from the scene towards the sun that the mountains are lit by (the visible sun). */
const SUN = skySunDirection();

/** The grid of points of one layer: rows from the foot to the ridge, columns along the arc. */
function layerGrid(ridge: Ridge, index: number): Vec3[][] {
  const { columns, arc, bottom, rows, crag } = MOUNTAINS;
  const seed = MOUNTAINS.seed + index * LAYER_SEED_STEP;
  const shape: RidgeShape = {
    seed,
    frequency: ridge.frequency,
    minHeight: ridge.minHeight,
    maxHeight: ridge.maxHeight,
  };
  const tops = Array.from({ length: columns + 1 }, (_, c) => ridgeHeight(shape, c / columns));

  return rows.map((share, row) =>
    tops.map((top, column) => {
      // The foot row stays put; every other row is shaken a little so the faces are not a grid.
      const shaken = row > 0;
      const noise = (channel: number) => (shaken ? vertexNoise(seed, column, row, channel) : 0);
      const angle =
        degToRad(arc.startDeg + ((arc.endDeg - arc.startDeg) * column) / columns) +
        (noise(CHANNEL.tangential) * crag.tangential) / ridge.radius;
      const radius = ridge.radius + noise(CHANNEL.radial) * crag.radial;
      const span = top - bottom;
      return {
        x: Math.cos(angle) * radius,
        y:
          bottom +
          span *
            (share + noise(CHANNEL.vertical) * crag.vertical * (row === rows.length - 1 ? 0 : 1)),
        z: -Math.sin(angle) * radius,
      };
    }),
  );
}

/** Two triangles per cell, the diagonal alternating so the faces do not line up in rows. */
function gridTriangles(grid: readonly Vec3[][]): Triangle[] {
  const triangles: Triangle[] = [];
  for (let row = 0; row + 1 < grid.length; row += 1) {
    const lower = grid[row];
    const upper = grid[row + 1];
    if (!lower || !upper) continue;
    for (let column = 0; column + 1 < lower.length; column += 1) {
      const a = lower[column];
      const b = lower[column + 1];
      const c = upper[column];
      const d = upper[column + 1];
      if (!a || !b || !c || !d) continue;
      if ((row + column) % 2 === 0) triangles.push([a, b, c], [b, d, c]);
      else triangles.push([a, b, d], [a, d, c]);
    }
  }
  return triangles;
}

const rock = new Color();
const footColor = new Color(MOUNTAINS.foot.color);
const snowColor = new Color(MOUNTAINS.snow.color);
const shadowTint = new Color(MOUNTAINS.light.shadowTint);
const hazeColor = new Color(MOUNTAINS.haze);

/** One layer: rock by height, strata, baked sun/shadow, snow caps and haze, in vertex colours. */
function layerGeometry(ridge: Ridge, index: number): BufferGeometry {
  const geometry = prepare(
    trianglesGeometry(gridTriangles(layerGrid(ridge, index)), CENTER, "towards"),
  );
  const { foot, snow, strata, light, spurs, arc } = MOUNTAINS;
  const seed = MOUNTAINS.seed + index * LAYER_SEED_STEP;
  const arcStart = degToRad(arc.startDeg);
  const arcSpan = degToRad(arc.endDeg - arc.startDeg);
  rock.set(ridge.color);
  const base = rock.clone();

  return paintByNormal(geometry, (position, normal, out) => {
    const share = clamp01(position.y / ridge.maxHeight);
    const valley = 1 - smoothstep(0, foot.height, share);
    out.copy(base).lerp(footColor, valley);

    const along = (Math.atan2(-position.z, position.x) - arcStart) / arcSpan;
    const spur = fbm1D(seed + SPUR_SEED, along * spurs.frequency, MOUNTAINS.noise);
    out.multiplyScalar(1 - spurs.amount * (1 - spur) * valley);

    const band = Math.floor(share * strata.bands) % 2;
    out.multiplyScalar(1 - strata.amount * band);

    const lit = Math.max(-1, Math.min(1, normal.dot(SUN)));
    out.multiplyScalar(light.ambient + light.amount * lit);
    out.lerp(shadowTint, light.tintAmount * clamp01(-lit));

    const cover = snowAmount(position.y / ridge.maxHeight, normal.y, {
      line: ridge.snowLine,
      soft: snow.soft,
      slopeBias: snow.slopeBias,
    });
    if (cover > 0) {
      // Snow in the shade is a little bluer and darker than snow in the sun.
      const sunny = snow.shade + (1 - snow.shade) * clamp01(lit + 1);
      out.lerp(rock.copy(snowColor).multiplyScalar(sunny), cover);
    }

    out.lerp(hazeColor, clamp01(ridge.haze + MOUNTAINS.footHaze * valley * (1 - ridge.haze)));
  });
}

/** The geometry of one mountain layer (the heavy part of the build: one stage per layer). */
export function mountainLayerGeometry(index: number): BufferGeometry {
  const ridge = MOUNTAINS.ridges[index];
  if (!ridge) throw new Error(`There is no mountain layer ${index}`);
  return layerGeometry(ridge, index);
}

/** Merge the layers into the one mountain mesh (the layers are consumed). */
export function assembleMountains(layers: readonly BufferGeometry[], mats: MaterialSet): Group {
  const batch = new MeshBatch();
  for (const layer of layers) batch.add(layer);
  const group = new Group();
  group.name = "mountains";
  group.add(batch.toMesh("mountains", mats.backdrop));
  return group;
}

/**
 * Seven layered mountain ranges on an arc far behind the town, merged into one vertex-coloured mesh
 * ("mountains", unlit material, one draw call): fractal ridgelines (`ridgeHeight`), craggy faces,
 * snow on the highest peaks and haze growing with distance. Fog does the rest.
 */
export function createMountains(mats: MaterialSet): Group {
  return assembleMountains(
    MOUNTAINS.ridges.map((_, index) => mountainLayerGeometry(index)),
    mats,
  );
}
