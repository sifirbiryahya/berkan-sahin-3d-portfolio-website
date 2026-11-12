import type { BufferGeometry } from "three";

import { PLAYGROUND_COLORS, SWING_SET } from "@/config/playground";

import { block } from "../parts/style";

import { bar, emptyPlaygroundParts, type PlaygroundParts } from "./parts";

/**
 * The fixed frame of the swing set, beam along x at `beamHeight`, centred on the item: two A-frames
 * (painted) and the beam (timber).
 */
export function swingFrameParts(): PlaygroundParts {
  const { width, beamHeight, legSpread, legSize, beamRadius, brace } = SWING_SET;
  const parts = emptyPlaygroundParts();
  for (const side of [-1, 1]) {
    const x = (side * width) / 2;
    for (const foot of [-1, 1]) {
      parts.paint.push(
        bar(
          { x, y: 0, z: foot * legSpread },
          { x, y: beamHeight, z: 0 },
          legSize,
          PLAYGROUND_COLORS.frame,
          false,
        ),
      );
    }
    // A cross brace low between the legs of each A-frame.
    const braceY = beamHeight * brace.heightShare;
    const braceHalf = legSpread * (1 - braceY / beamHeight);
    parts.paint.push(
      bar(
        { x, y: braceY, z: -braceHalf },
        { x, y: braceY, z: braceHalf },
        legSize * brace.sizeShare,
        PLAYGROUND_COLORS.frameDark,
        false,
      ),
    );
  }
  parts.wood.push(
    block({
      size: { x: width + legSize * 2, y: beamRadius * 2, z: beamRadius * 2 },
      at: { x: 0, y: beamHeight, z: 0 },
      surface: "timber",
      color: PLAYGROUND_COLORS.wood,
    }),
  );
  return parts;
}

/**
 * One seat with its two chains, in the frame of its pivot (on the beam, the seat hangs below in
 * -y). Painted: one draw call per seat, so each seat can swing on its own.
 */
export function swingSeatParts(): BufferGeometry[] {
  const { beamHeight, seats } = SWING_SET;
  const drop = beamHeight - seats.height;
  const parts: BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const x = (side * seats.chainSpread) / 2;
    parts.push(
      bar(
        { x, y: 0, z: 0 },
        { x, y: -drop, z: 0 },
        seats.chainSize,
        PLAYGROUND_COLORS.chain,
        false,
      ),
    );
  }
  parts.push(
    block({
      size: { x: seats.width, y: seats.thickness, z: seats.depth },
      at: { x: 0, y: -drop - seats.thickness / 2, z: 0 },
      surface: null,
      color: PLAYGROUND_COLORS.red,
    }),
  );
  return parts;
}
