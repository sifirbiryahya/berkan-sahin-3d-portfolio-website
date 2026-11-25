import type { BufferGeometry } from "three";

import { PLAYGROUND_DETAIL } from "@/config/park";
import type { Vec3 } from "@/lib/geometry";

import { cylinderGeometry, place } from "@/three/geometry/shapes";

import { block, styled } from "../parts/style";

const QUARTER_TURN = Math.PI / 2;
const HALF = 1 / 2;

/** The axis a bolt head faces along (the way it sticks out of the metal). */
export type BoltFacing = "x" | "y" | "z";

/**
 * The hexagonal head of a bolt standing on a surface at `at`, sticking out `sign` (1 or -1) along
 * `facing`. Made in the item's frame like the rest; it belongs on the metal batch.
 */
export function boltHead(at: Vec3, facing: BoltFacing, sign: 1 | -1 = 1): BufferGeometry {
  const { radius, height, sides, color } = PLAYGROUND_DETAIL.bolt;
  const head = cylinderGeometry(radius, radius, height, sides);
  // The cylinder stands on y = 0; turn it so its axis runs along `facing`, then set it on the surface.
  const rotation =
    facing === "x"
      ? { x: 0, y: 0, z: -QUARTER_TURN * sign }
      : facing === "z"
        ? { x: QUARTER_TURN * sign, y: 0, z: 0 }
        : { x: sign === 1 ? 0 : Math.PI, y: 0, z: 0 };
  return styled(place(head, { rotation, position: at }), null, color);
}

/**
 * A chain hanging from the origin straight down by `drop` metres, in the frame of its pivot: little
 * links one under the other, every second one turned a quarter about the chain (so it reads as a
 * chain from every side). `pitchScale` spreads the links (the low tier uses fewer). All plain
 * vertex colour (the seats swing on meshes of their own on the flat material).
 */
export function chainLinks(
  drop: number,
  at: { x: number; z: number },
  pitchScale = 1,
): BufferGeometry[] {
  const { length, width, thickness, pitch, color } = PLAYGROUND_DETAIL.chain;
  const step = pitch * pitchScale;
  const count = Math.max(1, Math.floor(drop / step));
  const spacing = drop / count;
  const links: BufferGeometry[] = [];
  for (let i = 0; i < count; i += 1) {
    const flat = i % 2 === 0;
    links.push(
      block({
        size: flat ? { x: width, y: length, z: thickness } : { x: thickness, y: length, z: width },
        at: { x: at.x, y: -(i + HALF) * spacing, z: at.z },
        surface: null,
        color,
      }),
    );
  }
  return links;
}
