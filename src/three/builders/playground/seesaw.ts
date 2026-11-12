import type { BufferGeometry } from "three";

import { PLAYGROUND_COLORS, SEESAW } from "@/config/playground";

import { block } from "../parts/style";

import { emptyPlaygroundParts, type PlaygroundParts } from "./parts";

/** The fulcrum of the seesaw: a low painted block with a timber cap, under the plank's pivot. */
export function seesawBaseParts(): PlaygroundParts {
  const { pivotHeight, base } = SEESAW;
  const parts = emptyPlaygroundParts();
  parts.paint.push(
    block({
      size: { x: base.width, y: pivotHeight, z: base.depth },
      at: { x: 0, y: pivotHeight / 2, z: 0 },
      surface: null,
      color: PLAYGROUND_COLORS.frame,
      omit: ["ny"],
    }),
  );
  return parts;
}

/**
 * The plank with a seat and a handle at each end, in the frame of its pivot (the plank lies along
 * x on top of the pivot). One painted mesh, so it can tilt as a whole.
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
          color: PLAYGROUND_COLORS.frameDark,
          omit: ["ny"],
        }),
      );
    }
    parts.push(
      block({
        size: { x: handle.size, y: handle.size, z: handle.width },
        at: { x: handleX, y: plank.thickness + handle.height, z: 0 },
        surface: null,
        color: PLAYGROUND_COLORS.yellow,
      }),
    );
  }
  return parts;
}
