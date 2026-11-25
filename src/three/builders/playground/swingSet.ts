import type { BufferGeometry } from "three";

import {
  PLAYGROUND_COLORS,
  PLAYGROUND_DETAIL,
  SWING_SET,
  type PlaygroundDetail,
} from "@/config/park";

import { tube } from "../gym/kit";
import { block } from "../parts/style";

import { boltHead, chainLinks } from "./hardware";
import { bar, emptyPlaygroundParts, type PlaygroundParts } from "./parts";

/**
 * The fixed frame of the swing set, beam along x at `beamHeight`, centred on the item: two A-frames
 * (painted navy, bolted together at the top and braced low) and the beam, a round stainless tube
 * with a hanger over every seat.
 */
export function swingFrameParts(detail: PlaygroundDetail): PlaygroundParts {
  const { width, beamHeight, legSpread, legSize, beamRadius, brace, plate } = SWING_SET;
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
    // A steel plate where the legs meet under the beam, bolted on both faces.
    parts.metal.push(
      block({
        size: { x: legSize * plate.width, y: legSize * plate.height, z: legSize * plate.depth },
        at: { x, y: beamHeight - legSize * plate.drop, z: 0 },
        surface: null,
        color: PLAYGROUND_COLORS.steel,
      }),
    );
    if (detail.bolts) {
      for (const row of plate.boltRows) {
        for (const face of [-1, 1] as const) {
          parts.metal.push(
            boltHead(
              {
                x: x + face * legSize * plate.boltOffset,
                y: beamHeight - legSize * (plate.drop - row * plate.boltRise),
                z: 0,
              },
              "x",
              face,
            ),
          );
        }
      }
    }
  }
  parts.metal.push(
    tube(
      { x: -(width / 2 + legSize), y: beamHeight, z: 0 },
      { x: width / 2 + legSize, y: beamHeight, z: 0 },
      beamRadius,
      PLAYGROUND_DETAIL.tubeSides,
      PLAYGROUND_COLORS.steel,
      true,
    ),
  );
  return parts;
}

/**
 * One seat with its two chains, in the frame of its pivot (on the beam, the seat hangs below in
 * -y). One mesh per seat (flat material), so each seat can swing on its own: an oxblood rubber seat,
 * links of chain, and a small steel hanger on the beam.
 */
export function swingSeatParts(detail: PlaygroundDetail): BufferGeometry[] {
  const { beamHeight, seats } = SWING_SET;
  const drop = beamHeight - seats.height;
  const parts: BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const x = (side * seats.chainSpread) / 2;
    parts.push(...chainLinks(drop, { x, z: 0 }, detail.chainPitchScale));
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
