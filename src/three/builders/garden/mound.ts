import { BufferGeometry, Color, Float32BufferAttribute, Vector3 } from "three";

import { BED_STYLE, type FlowerBed } from "@/config/garden";

import { prepare } from "@/three/geometry/attributes";
import { between, mulberry32, spread } from "@/three/geometry/rng";

import { speciesPalette } from "../flowers/species";

const COMPONENTS = 3;
const HALF = 0.5;
const PER_CELL = 2;
const PER_TRIANGLE = 3;

interface MoundVertex {
  point: Vector3;
  color: Color;
}

/** A bed's mound: its geometry, and how high it is above the soil at a point of the ground. */
export interface Mound {
  geometry: BufferGeometry;
  /** Height above the soil at (x, z) (the grid's own heights, read between its vertices). */
  heightAt: (x: number, z: number) => number;
}

/** The colours a bed's mound is tinted with (darkened): its tint's own, or its flowers'. */
function bedColors(bed: FlowerBed): Color[] {
  const hex =
    bed.moundTint?.colors ??
    bed.palette ??
    bed.mix.flatMap((entry) => speciesPalette(entry.species));
  return hex.map((value) => new Color(value).multiplyScalar(BED_STYLE.mound.tintShade));
}

/**
 * The leafy mound of one bed: a low heightfield over its soil, a jittered grid of about one vertex
 * per `BED_STYLE.mound.cell` metres (two triangles a cell, facing up). Every face is one flat
 * colour (the mean of its three vertices'): a green with a random brightness and, on some
 * vertices, a little of the bed's flower colours, so it reads as foliage, not as a gradient.
 */
export function bedMound(bed: FlowerBed): Mound {
  const { mound, soil, kerb } = BED_STYLE;
  const random = mulberry32(bed.seed + mound.seedOffset);
  const halfX = bed.width * HALF - soil.inset - mound.rim;
  const halfZ = bed.depth * HALF - soil.inset - mound.rim;
  const columns = Math.max(1, Math.round((halfX * 2) / mound.cell));
  const rows = Math.max(1, Math.round((halfZ * 2) / mound.cell));
  const stepX = (halfX * 2) / columns;
  const stepZ = (halfZ * 2) / rows;
  const ground = kerb.height + soil.thickness;
  const greens = mound.greens.map((value) => new Color(value));
  const tints = bedColors(bed);
  const tintShare = bed.moundTint?.share ?? mound.tint.share;
  const tintMix = bed.moundTint?.mix ?? mound.tint.mix;

  const grid: MoundVertex[][] = [];
  for (let row = 0; row <= rows; row += 1) {
    const line: MoundVertex[] = [];
    for (let column = 0; column <= columns; column += 1) {
      const edge = row === 0 || row === rows || column === 0 || column === columns;
      const x =
        bed.center.x - halfX + column * stepX + (edge ? 0 : spread(random, stepX * mound.jitter));
      const z =
        bed.center.z - halfZ + row * stepZ + (edge ? 0 : spread(random, stepZ * mound.jitter));
      const height = edge ? mound.edgeHeight : between(random, mound.height.min, mound.height.max);
      const green = greens[Math.floor(random() * greens.length)];
      const tint = tints[Math.floor(random() * tints.length)];
      if (!green || !tint) throw new Error(`Flower bed ${bed.id} has no colours`);
      const color = green.clone().multiplyScalar(between(random, mound.shade.min, mound.shade.max));
      if (random() < tintShare) color.lerp(tint, tintMix);
      line.push({ point: new Vector3(x, ground + height, z), color });
    }
    grid.push(line);
  }

  const positions = new Float32Array(rows * columns * PER_CELL * PER_TRIANGLE * COMPONENTS);
  const colors = new Float32Array(positions.length);
  let offset = 0;
  const face = (a: MoundVertex, b: MoundVertex, c: MoundVertex) => {
    // Plain sums of the linear components (the colours are already linear).
    const mean = a.color
      .clone()
      .add(b.color)
      .add(c.color)
      .multiplyScalar(1 / PER_TRIANGLE);
    for (const vertex of [a, b, c]) {
      positions[offset] = vertex.point.x;
      positions[offset + 1] = vertex.point.y;
      positions[offset + 2] = vertex.point.z;
      colors[offset] = mean.r;
      colors[offset + 1] = mean.g;
      colors[offset + 2] = mean.b;
      offset += COMPONENTS;
    }
  };
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const a = grid[row]?.[column];
      const b = grid[row]?.[column + 1];
      const c = grid[row + 1]?.[column + 1];
      const d = grid[row + 1]?.[column];
      if (!a || !b || !c || !d) throw new Error("The mound's grid has a hole");
      // Facing up; the diagonal alternates so the faces do not all lean one way.
      if ((row + column) % 2 === 0) {
        face(a, d, c);
        face(a, c, b);
      } else {
        face(a, d, b);
        face(b, d, c);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, COMPONENTS));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, COMPONENTS));
  geometry.computeVertexNormals();

  const heightAt = (x: number, z: number): number => {
    const u = Math.min(columns, Math.max(0, (x - (bed.center.x - halfX)) / stepX));
    const v = Math.min(rows, Math.max(0, (z - (bed.center.z - halfZ)) / stepZ));
    const column = Math.min(columns - 1, Math.floor(u));
    const row = Math.min(rows - 1, Math.floor(v));
    const height = (r: number, c: number) => (grid[r]?.[c]?.point.y ?? ground) - ground;
    const along = u - column;
    const down = v - row;
    const near = height(row, column) * (1 - along) + height(row, column + 1) * along;
    const far = height(row + 1, column) * (1 - along) + height(row + 1, column + 1) * along;
    return near * (1 - down) + far * down;
  };
  return { geometry: prepare(geometry), heightAt };
}
