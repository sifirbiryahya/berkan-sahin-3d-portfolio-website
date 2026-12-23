import {
  CylinderGeometry,
  Matrix4,
  OctahedronGeometry,
  Quaternion,
  Vector3,
  type BufferGeometry,
} from "three";

import { DOT_FONT, DOT_GLYPH, type BulbSign } from "@/config/lunapark/decor";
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

/** How many columns a text takes in the dot font: five per letter and a blank one between letters. */
export function signColumns(text: string): number {
  const letters = [...text].length;
  return letters * DOT_GLYPH.columns + Math.max(0, letters - 1) * DOT_GLYPH.gapColumns;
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
  const top = center.y + ((DOT_GLYPH.rows - 1) * dotSpacingM) / 2;
  const bulbs: BufferGeometry[] = [];
  [...sign.text].forEach((letter, index) => {
    const glyph = DOT_FONT[letter];
    if (!glyph) return;
    const firstColumn = index * (DOT_GLYPH.columns + DOT_GLYPH.gapColumns);
    glyph.forEach((row, rowIndex) => {
      [...row].forEach((cell, columnIndex) => {
        if (cell !== "X") return;
        bulbs.push(
          bulb(
            {
              x: left + along * (firstColumn + columnIndex) * dotSpacingM,
              y: top - rowIndex * dotSpacingM,
              z: center.z,
            },
            dotRadiusM,
            color,
          ),
        );
      });
    });
  });
  return bulbs;
}
