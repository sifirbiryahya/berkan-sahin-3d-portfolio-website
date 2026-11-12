import type { BufferGeometry } from "three";

import type { BirdShape } from "@/config/birds";

import { mergeOrThrow } from "@/three/geometry/merge";

import { block } from "../parts/style";

/** Height of the body's underside above the ground (the legs are too small to model). */
const FEET_LIFT = 0.03;
/** Wings and tail sit this share of the body height above its middle. */
const WING_LIFT = 0.25;
/** Wings and tail are thin slabs. */
const SLAB = 0.015;
/** The tail is this share of the body width and length. */
const TAIL = { width: 0.8, length: 0.35 } as const;

/**
 * One bird as a single geometry of vertex-coloured boxes: body, head, beak, a tail and two wings
 * spread out along x. Standing on y = 0, facing +z. The wings beat in the flock's vertex shader:
 * everything further out than half the body width is lifted with the flap.
 */
export function birdGeometry(shape: BirdShape): BufferGeometry {
  const { body, head, wing, colors, beak } = shape;
  const bodyY = FEET_LIFT + body.height / 2;
  const parts = [
    block({
      size: { x: body.width, y: body.height, z: body.length },
      at: { x: 0, y: bodyY, z: 0 },
      surface: null,
      color: colors.body,
    }),
    block({
      size: { x: head.size, y: head.size, z: head.size },
      at: { x: 0, y: bodyY + body.height / 2 + head.lift - head.size / 2, z: body.length / 2 },
      surface: null,
      color: colors.head,
    }),
    block({
      size: { x: beak.size, y: beak.size, z: beak.length },
      at: {
        x: 0,
        y: bodyY + body.height / 2 + head.lift - head.size / 2,
        z: body.length / 2 + head.size / 2 + beak.length / 2,
      },
      surface: null,
      color: colors.beak,
    }),
    block({
      size: { x: body.width * TAIL.width, y: SLAB, z: body.length * TAIL.length },
      at: {
        x: 0,
        y: bodyY + body.height * WING_LIFT,
        z: -body.length / 2 - (body.length * TAIL.length) / 2,
      },
      surface: null,
      color: colors.wing,
    }),
  ];
  for (const side of [-1, 1]) {
    parts.push(
      block({
        size: { x: wing.span, y: SLAB, z: wing.chord },
        at: {
          x: side * (body.width / 2 + wing.span / 2),
          y: bodyY + body.height * WING_LIFT,
          z: 0,
        },
        surface: null,
        color: colors.wing,
      }),
    );
  }
  return mergeOrThrow(parts, "bird");
}
