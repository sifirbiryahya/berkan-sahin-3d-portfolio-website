import { BufferGeometry, Color, Float32BufferAttribute, Group, Vector3 } from "three";

import { MOUNTAINS } from "@/config/scenery";
import { degToRad, type Vec3 } from "@/lib/geometry";

import { paintByNormal, prepare } from "@/three/geometry/attributes";
import { MeshBatch } from "@/three/geometry/batch";
import { clamp01, smoothstep } from "@/three/geometry/math";
import type { MaterialSet } from "@/three/materials/createMaterialSet";
import { skySunDirection } from "@/three/world/sunDirection";

import { fbm1D, ridgeHeight, snowAmount, vertexNoise, type RidgeShape } from "./mountainShape";

type Ridge = (typeof MOUNTAINS.ridges)[number];
/** How finely a layer is divided: the full grid, or the low tier's. */
export type MountainGrid = "full" | "low";
const XYZ = 3;
/** Each layer has its own noise pattern. */
const LAYER_SEED_STEP = 977;
/** Seed offset of the spur streaks (a different pattern from the ridgeline). */
const SPUR_SEED = 5003;
/** Channels of the per-vertex noise (sideways, along the arc, up and down). */
const CHANNEL = { radial: 1, tangential: 2, vertical: 3 } as const;

/** Unit vector from the scene towards the sun that the mountains are lit by (the visible sun). */
const SUN = skySunDirection();

/** The grid of points of one layer: rows from the foot to the ridge, columns along the arc. */
function layerGrid(ridge: Ridge, index: number, grid: MountainGrid): Vec3[][] {
  const { arc, bottom, crag } = MOUNTAINS;
  const { columns, rows } = grid === "low" ? MOUNTAINS.low : MOUNTAINS;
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

/**
 * The grid as one surface with shared vertices: two triangles per cell, the diagonal alternating so
 * the faces do not line up in rows, wound to face the town, with smooth normals (the slopes shade
 * softly instead of facet by facet; docs/adr/0017).
 */
function gridGeometry(grid: readonly Vec3[][]): BufferGeometry {
  const columns = grid[0]?.length ?? 0;
  const positions: number[] = [];
  for (const row of grid) for (const point of row) positions.push(point.x, point.y, point.z);
  const index: number[] = [];
  for (let row = 0; row + 1 < grid.length; row += 1) {
    for (let column = 0; column + 1 < columns; column += 1) {
      const a = row * columns + column;
      const b = a + 1;
      const c = a + columns;
      const d = c + 1;
      if ((row + column) % 2 === 0) index.push(a, b, c, b, d, c);
      else index.push(a, b, d, a, d, c);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, XYZ));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  // Facing the town (the centre): if a middle vertex looks away, turn every triangle over.
  const probe = Math.floor(positions.length / XYZ / 2);
  const normal = new Vector3().fromBufferAttribute(geometry.getAttribute("normal"), probe);
  const toCentre = new Vector3()
    .fromBufferAttribute(geometry.getAttribute("position"), probe)
    .negate()
    .setY(0);
  if (normal.dot(toCentre) < 0) {
    const flipped: number[] = [];
    for (let i = 0; i < index.length; i += XYZ) {
      flipped.push(index[i] ?? 0, index[i + 2] ?? 0, index[i + 1] ?? 0);
    }
    geometry.setIndex(flipped);
    geometry.computeVertexNormals();
  }
  return prepare(geometry);
}

const rock = new Color();
const footColor = new Color(MOUNTAINS.foot.color);
const snowColor = new Color(MOUNTAINS.snow.color);
const shadowTint = new Color(MOUNTAINS.light.shadowTint);
const hazeColor = new Color(MOUNTAINS.haze);

/** One layer: rock by height, strata, baked sun/shadow, snow caps and haze, in vertex colours. */
function layerGeometry(ridge: Ridge, index: number, grid: MountainGrid): BufferGeometry {
  const geometry = gridGeometry(layerGrid(ridge, index, grid));
  const { foot, snow, strata, light, spurs, arc } = MOUNTAINS;
  const seed = MOUNTAINS.seed + index * LAYER_SEED_STEP;
  const arcStart = degToRad(arc.startDeg);
  const arcSpan = degToRad(arc.endDeg - arc.startDeg);
  rock.set(ridge.color);
  const base = rock.clone();

  const painted = paintByNormal(geometry, (position, normal, out) => {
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
  // Painted with the smooth normals; the (unlit) mesh keeps its faces' own, so every triangle
  // stays wound the way its normals point.
  painted.computeVertexNormals();
  return painted;
}

/** The geometry of one mountain layer (the heavy part of the build: one stage per layer). */
export function mountainLayerGeometry(index: number, grid: MountainGrid = "full"): BufferGeometry {
  const ridge = MOUNTAINS.ridges[index];
  if (!ridge) throw new Error(`There is no mountain layer ${index}`);
  return layerGeometry(ridge, index, grid);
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
export function createMountains(mats: MaterialSet, grid: MountainGrid = "full"): Group {
  return assembleMountains(
    MOUNTAINS.ridges.map((_, index) => mountainLayerGeometry(index, grid)),
    mats,
  );
}
