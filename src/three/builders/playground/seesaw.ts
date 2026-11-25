import type { BufferGeometry } from "three";

import { PLAYGROUND_COLORS, PLAYGROUND_DETAIL, SEESAW, type PlaygroundDetail } from "@/config/park";

import { tube } from "../gym/kit";
import { block } from "../parts/style";

import { boltHead } from "./hardware";
import { emptyPlaygroundParts, type PlaygroundParts } from "./parts";

/**
 * The fulcrum of the seesaw: a low navy block with a stainless pin through it, under the plank's
 * pivot (the plank itself is a moving part).
 */
export function seesawBaseParts(detail: PlaygroundDetail): PlaygroundParts {
  const { pivotHeight, base, pin } = SEESAW;
  const parts = emptyPlaygroundParts();
  const pinY = pivotHeight - pin.drop;
  const pinReach = base.depth / 2 + pin.overhang;
  parts.paint.push(
    block({
      size: { x: base.width, y: pivotHeight, z: base.depth },
      at: { x: 0, y: pivotHeight / 2, z: 0 },
      surface: null,
      color: PLAYGROUND_COLORS.frame,
      omit: ["ny"],
    }),
  );
  // The pin the plank turns on: a stainless tube across the block's top, with a bolt head at each end.
  parts.metal.push(
    tube(
      { x: 0, y: pinY, z: -pinReach },
      { x: 0, y: pinY, z: pinReach },
      pin.radius,
      PLAYGROUND_DETAIL.tubeSides,
      PLAYGROUND_COLORS.steel,
      true,
    ),
  );
  if (detail.bolts) {
    for (const side of [-1, 1] as const) {
      parts.metal.push(boltHead({ x: 0, y: pinY, z: side * pinReach }, "z", side));
    }
  }
  return parts;
}

/**
 * The plank with a seat and a handle at each end, in the frame of its pivot (the plank lies along
 * x on top of the pivot). One painted mesh, so it can tilt as a whole: a walnut plank, oxblood and
 * forest green seats, steel handles with a brass grip.
 */
export function seesawPlankParts(): BufferGeometry[] {
  const { plank, seat, handle } = SEESAW;
  const parts: BufferGeometry[] = [
    block({
      size: { x: plank.length, y: plank.thickness, z: plank.width },
      at: { x: 0, y: plank.thickness / 2, z: 0 },
      surface: null,
      color: PLAYGROUND_COLORS.wood,
    }),
  ];
  for (const side of [-1, 1]) {
    const end = side * (plank.length / 2 - seat.length / 2);
    parts.push(
      block({
        size: { x: seat.length, y: seat.lift, z: plank.width },
        at: { x: end, y: plank.thickness + seat.lift / 2, z: 0 },
        surface: null,
        color: side < 0 ? PLAYGROUND_COLORS.red : PLAYGROUND_COLORS.green,
        omit: ["ny"],
      }),
    );
    const handleX = side * (plank.length / 2 - handle.inset);
    for (const sz of [-1, 1]) {
      parts.push(
        block({
          size: { x: handle.size, y: handle.height, z: handle.size },
          at: {
            x: handleX,
            y: plank.thickness + handle.height / 2,
            z: (sz * (handle.width - handle.size)) / 2,
          },
          surface: null,
          color: PLAYGROUND_COLORS.steel,
          omit: ["ny"],
        }),
      );
    }
    parts.push(
      block({
        size: { x: handle.size, y: handle.size, z: handle.width },
        at: { x: handleX, y: plank.thickness + handle.height, z: 0 },
        surface: null,
        color: PLAYGROUND_COLORS.brass,
      }),
    );
  }
  return parts;
}
