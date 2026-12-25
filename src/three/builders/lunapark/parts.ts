import {
  CylinderGeometry,
  Matrix4,
  OctahedronGeometry,
  PlaneGeometry,
  Quaternion,
  Vector3,
  type BufferGeometry,
} from "three";

import { DOT_FONT, DOT_GLYPH, LOW_SIGN_WEIGHT, type BulbSign } from "@/config/lunapark/decor";
import type { Vec3 } from "@/lib/geometry";

import { paint, prepare } from "@/three/geometry/attributes";
import { boxGeometry, place } from "@/three/geometry/shapes";

/**
 * Small shapes the fun fair is made of (stage 12F): a beam between two points, a box turned about
 * its middle, a bulb (an octahedron: 8 triangles) and a sign written in bulbs. Every part is
 * prepared and painted, ready to merge. Nothing here is shared between calls.
 */

const UP = new Vector3(0, 1, 0);
const HALF = 1 / 2;
const beamDirection = new Vector3();
const beamMiddle = new Vector3();
const beamTurn = new Quaternion();
const beamUnit = new Vector3(1, 1, 1);
const beamMatrix = new Matrix4();

/** A square beam of side `size` from `from` to `to` (its ends are flat). */
export function beam(from: Vec3, to: Vec3, size: number, color: string): BufferGeometry {
  beamDirection.set(to.x - from.x, to.y - from.y, to.z - from.z);
  const length = beamDirection.length();
  beamMiddle.set((from.x + to.x) * HALF, (from.y + to.y) * HALF, (from.z + to.z) * HALF);
  beamTurn.setFromUnitVectors(UP, beamDirection.normalize());
  const geometry = boxGeometry({ x: size, y: length, z: size });
  geometry.applyMatrix4(beamMatrix.compose(beamMiddle, beamTurn, beamUnit));
  return paint(geometry, color);
}

const WIRE_SIDES = 3;

/**
 * A wire of thickness `size` from `from` to `to`: three sides and open ends (6 triangles, half of a
 * beam's 12), for the low tier's many thin lines whose ends are hidden in what they join.
 */
export function wire(from: Vec3, to: Vec3, size: number, color: string): BufferGeometry {
  beamDirection.set(to.x - from.x, to.y - from.y, to.z - from.z);
  const length = beamDirection.length();
  beamMiddle.set((from.x + to.x) * HALF, (from.y + to.y) * HALF, (from.z + to.z) * HALF);
  beamTurn.setFromUnitVectors(UP, beamDirection.normalize());
  const geometry = prepare(
    new CylinderGeometry(size * HALF, size * HALF, length, WIRE_SIDES, 1, true),
  );
  geometry.applyMatrix4(beamMatrix.compose(beamMiddle, beamTurn, beamUnit));
  return paint(geometry, color);
}

/** A box of `size` turned by `rotation` (radians, about x, y, z) about its own middle, then put at `at`. */
export function turnedBox(size: Vec3, at: Vec3, rotation: Vec3, color: string): BufferGeometry {
  const geometry = boxGeometry(size);
  place(geometry, { position: at, rotation });
  return paint(geometry, color);
}

/** A glowing bulb: a small octahedron (the glass material is unlit, so its vertex colour is what shines). */
export function bulb(at: Vec3, radius: number, color: string): BufferGeometry {
  const geometry = prepare(new OctahedronGeometry(radius, 0));
  place(geometry, { position: at });
  return paint(geometry, color);
}

/** Corners of a triangle. */
const TRIANGLE = 3;

/**
 * A bulb on a board, seen from its front only (`way` 1: from +z, -1: from -z): the half of the
 * octahedron that sticks out, since the other one is behind it and never seen.
 */
export function boardBulb(
  at: Vec3,
  radius: number,
  color: string,
  way: 1 | -1 = 1,
): BufferGeometry {
  const whole = prepare(new OctahedronGeometry(radius, 0));
  const from = whole.getAttribute("position");
  const front: number[] = [];
  for (let first = 0; first < from.count; first += TRIANGLE) {
    const depth = from.getZ(first) + from.getZ(first + 1) + from.getZ(first + 2);
    if (depth * way > 0) front.push(first, first + 1, first + 2);
  }
  whole.setIndex(front);
  const geometry = whole.toNonIndexed();
  whole.dispose();
  place(geometry, { position: at });
  return paint(geometry, color);
}

/** How many columns a text takes in the dot font: five per letter and a blank one between letters. */
export function signColumns(text: string): number {
  const letters = [...text].length;
  return letters * DOT_GLYPH.columns + Math.max(0, letters - 1) * DOT_GLYPH.gapColumns;
}

/** How many rows higher than the others a glyph stands (the dot of İ). */
function rise(letter: string): number {
  return Math.max(0, (DOT_FONT[letter]?.length ?? DOT_GLYPH.rows) - DOT_GLYPH.rows);
}

/** How many rows a text takes in the dot font: the letters' seven and the highest dot over them. */
export function signRows(text: string): number {
  return DOT_GLYPH.rows + Math.max(0, ...[...text].map(rise));
}

/** The factor a sign is written larger by on the tier: `lowScale` on the low tier, else 1. */
export function lowScaled(foliageScale: number, lowScale: number): number {
  return foliageScale < 1 ? lowScale : 1;
}

/** A sign written `scale` times as large. */
export function scaledSign(sign: BulbSign, scale: number): BulbSign {
  if (scale === 1) return sign;
  return { ...sign, dotSpacingM: sign.dotSpacingM * scale, dotRadiusM: sign.dotRadiusM * scale };
}

/**
 * A sign written with bulbs in the x-y plane, read from the south (+z) or from the north: `center`
 * is the middle of the block of text, a bulb stands at every `X` cell of the glyphs. A letter the
 * font lacks is left blank.
 */
export function signBulbs(
  sign: BulbSign,
  center: Vec3,
  facing: "south" | "north" = "south",
): BufferGeometry[] {
  const { dotSpacingM, dotRadiusM, color } = sign;
  const columns = signColumns(sign.text);
  // The first column stands at the reader's left: west seen from the south, east from the north.
  const along = facing === "south" ? 1 : -1;
  const left = center.x - (along * ((columns - 1) * dotSpacingM)) / 2;
  const rows = signRows(sign.text);
  const top = center.y + ((rows - 1) * dotSpacingM) / 2;
  const bulbs: BufferGeometry[] = [];
  [...sign.text].forEach((letter, index) => {
    const glyph = DOT_FONT[letter];
    if (!glyph) return;
    const firstColumn = index * (DOT_GLYPH.columns + DOT_GLYPH.gapColumns);
    const firstRow = rows - DOT_GLYPH.rows - rise(letter);
    glyph.forEach((row, rowIndex) => {
      [...row].forEach((cell, columnIndex) => {
        if (cell !== "X") return;
        bulbs.push(
          boardBulb(
            {
              x: left + along * (firstColumn + columnIndex) * dotSpacingM,
              y: top - (firstRow + rowIndex) * dotSpacingM,
              z: center.z,
            },
            dotRadiusM,
            color,
            along,
          ),
        );
      });
    });
  });
  return bulbs;
}

/** A block of lit cells of a glyph: its first column and row, and how many of each it covers. */
export interface CellBlock {
  column: number;
  row: number;
  columns: number;
  rows: number;
}

/** The lit cells of a glyph as blocks: runs along a row, joined with the same run of the row below. */
export function glyphBlocks(glyph: readonly string[]): CellBlock[] {
  const blocks: CellBlock[] = [];
  glyph.forEach((cells, row) => {
    for (const run of cells.matchAll(/X+/g)) {
      const above = blocks.find(
        (block) =>
          block.column === run.index &&
          block.columns === run[0].length &&
          block.row + block.rows === row,
      );
      if (above) above.rows += 1;
      else blocks.push({ column: run.index, row, columns: run[0].length, rows: 1 });
    }
  });
  return blocks;
}

/**
 * The same sign for the low tier, whose bulbs would be smaller than a pixel on a phone: every block
 * of lit cells is one flat glowing bar, heavier than its cells (`LOW_SIGN_WEIGHT`), so the letters are
 * solid and readable from afar (and cost 2 triangles a block instead of 4 a bulb).
 */
export function signBars(
  sign: BulbSign,
  center: Vec3,
  facing: "south" | "north" = "south",
): BufferGeometry[] {
  const { dotSpacingM, color } = sign;
  const columns = signColumns(sign.text);
  const along = facing === "south" ? 1 : -1;
  const left = center.x - along * (columns - 1) * dotSpacingM * HALF;
  const rows = signRows(sign.text);
  const top = center.y + (rows - 1) * dotSpacingM * HALF;
  const heavier = (LOW_SIGN_WEIGHT - 1) * dotSpacingM;
  return [...sign.text].flatMap((letter, index) => {
    const firstColumn = index * (DOT_GLYPH.columns + DOT_GLYPH.gapColumns);
    const firstRow = rows - DOT_GLYPH.rows - rise(letter);
    return glyphBlocks(DOT_FONT[letter] ?? []).map((block) => {
      const geometry = prepare(
        new PlaneGeometry(
          block.columns * dotSpacingM + heavier,
          block.rows * dotSpacingM + heavier,
        ),
      );
      const middle = firstColumn + block.column + (block.columns - 1) * HALF;
      place(geometry, {
        position: {
          x: left + along * middle * dotSpacingM,
          y: top - (firstRow + block.row + (block.rows - 1) * HALF) * dotSpacingM,
          z: center.z,
        },
        rotation: { x: 0, y: facing === "south" ? 0 : Math.PI, z: 0 },
      });
      return paint(geometry, color);
    });
  });
}

/** A sign for the tier: bulbs, or solid bars when small parts are left out (`foliageScale` below 1). */
export function tierSign(
  sign: BulbSign,
  center: Vec3,
  foliageScale: number,
  facing: "south" | "north" = "south",
): BufferGeometry[] {
  return foliageScale < 1 ? signBars(sign, center, facing) : signBulbs(sign, center, facing);
}
