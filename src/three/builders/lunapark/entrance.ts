import {
  BULB_COLORS,
  LIGHT_POSTS,
  LIGHT_STRING,
  LIGHT_STRINGS,
  LUNAPARK_ARCH,
  LUNAPARK_BENCHES,
  TICKET_BOOTH,
} from "@/config/lunapark/decor";
import { GROUND_Y } from "@/config/world";

import { instanceMatrix } from "@/three/geometry/instantiate";

import { benchParts } from "../createClutter";
import { isBuilt } from "../park/decor";
import { block } from "../parts/style";
import type { LunaparkBatches } from "./batches";
import { beam, bulb, signBulbs } from "./parts";

const HALF = 1 / 2;
/** A parabola `4 t (1 - t)` is 1 at its middle: the sag of a string is `sagM` there. */
const PARABOLA_PEAK = 4;

/**
 * The entrance arch on the north gate: two posts with gold caps, a dark board between them and the
 * sign "LUNAPARK" in bulbs on its south face, framed by a line of coloured bulbs along the board's
 * edge.
 */
export function addArch(batches: LunaparkBatches): void {
  const { x, z, postOffsetX, postSizeM, postHeightM, board, cap, colors, frame } = LUNAPARK_ARCH;
  for (const side of [-1, 1]) {
    batches.flat.add(
      block({
        size: { x: postSizeM, y: postHeightM, z: postSizeM },
        at: { x: x + side * postOffsetX, y: GROUND_Y + postHeightM * HALF, z },
        surface: null,
        color: colors.post,
        omit: ["ny"],
      }),
    );
    batches.flat.add(
      block({
        size: { x: cap.sizeM, y: cap.heightM, z: cap.sizeM },
        at: { x: x + side * postOffsetX, y: GROUND_Y + postHeightM + cap.heightM * HALF, z },
        surface: null,
        color: colors.cap,
      }),
    );
  }
  const boardY = board.bottomY + board.height * HALF;
  batches.flat.add(
    block({
      size: { x: board.width, y: board.height, z: board.thickness },
      at: { x, y: boardY, z },
      surface: null,
      color: colors.board,
    }),
  );
  const faceZ = z + board.thickness * HALF + LUNAPARK_ARCH.bulbLiftM;
  for (const part of signBulbs(LUNAPARK_ARCH.sign, { x, y: boardY, z: faceZ })) {
    batches.bulbs.add(part);
  }
  // The frame of bulbs along the board's four edges.
  const halfWidth = board.width * HALF - frame.insetM;
  const halfHeight = board.height * HALF - frame.insetM;
  const across = Math.max(1, Math.round((halfWidth * 2) / frame.spacingM));
  const up = Math.max(1, Math.round((halfHeight * 2) / frame.spacingM));
  let counter = 0;
  const frameBulb = (bx: number, by: number) => {
    batches.bulbs.add(
      bulb(
        { x: bx, y: by, z: faceZ },
        frame.radiusM,
        BULB_COLORS[counter % BULB_COLORS.length] ?? BULB_COLORS[0],
      ),
    );
    counter += 1;
  };
  for (let i = 0; i <= across; i += 1) {
    const bx = x - halfWidth + (i * halfWidth * 2) / across;
    frameBulb(bx, boardY + halfHeight);
    frameBulb(bx, boardY - halfHeight);
  }
  for (let i = 1; i < up; i += 1) {
    const by = boardY - halfHeight + (i * halfHeight * 2) / up;
    frameBulb(x - halfWidth, by);
    frameBulb(x + halfWidth, by);
  }
}

/**
 * The ticket booth just inside the gate on its west side: a box with a red roof, a counter and a
 * window on the side that faces the path, and "BİLET" in bulbs on a board on the roof.
 */
export function addBooth(batches: LunaparkBatches): void {
  const { x, z, width, depth, wallHeightM, roofOverhangM, roofM, counter, board, colors } =
    TICKET_BOOTH;
  batches.flat.add(
    block({
      size: { x: width, y: wallHeightM, z: depth },
      at: { x, y: GROUND_Y + wallHeightM * HALF, z },
      surface: null,
      color: colors.wall,
      omit: ["ny"],
    }),
  );
  batches.flat.add(
    block({
      size: { x: width + roofOverhangM * 2, y: roofM, z: depth + roofOverhangM * 2 },
      at: { x, y: GROUND_Y + wallHeightM + roofM * HALF, z },
      surface: null,
      color: colors.roof,
    }),
  );
  const east = x + width * HALF;
  batches.flat.add(
    block({
      size: {
        x: TICKET_BOOTH.window.thickness,
        y: TICKET_BOOTH.window.height,
        z: TICKET_BOOTH.window.length,
      },
      at: { x: east, y: GROUND_Y + counter.height + TICKET_BOOTH.window.offsetY, z },
      surface: null,
      color: TICKET_BOOTH.window.color,
    }),
  );
  batches.timber.add(
    block({
      size: { x: counter.depth, y: counter.thickness, z: counter.length },
      at: { x: east + counter.depth * HALF, y: GROUND_Y + counter.height, z },
      surface: "timber",
      color: colors.counter,
    }),
  );
  const boardY = GROUND_Y + wallHeightM + roofM + board.height * HALF;
  const boardZ = z + depth * HALF + roofOverhangM - board.thickness * HALF;
  batches.flat.add(
    block({
      size: { x: board.width, y: board.height, z: board.thickness },
      at: { x, y: boardY, z: boardZ },
      surface: null,
      color: colors.board,
    }),
  );
  const faceZ = boardZ + board.thickness * HALF + TICKET_BOOTH.bulbLiftM;
  for (const part of signBulbs(TICKET_BOOTH.sign, { x, y: boardY, z: faceZ })) {
    batches.bulbs.add(part);
  }
}

/** The posts and the strings of bulbs between them (the low tier hangs only the essential strings). */
export function addLightStrings(batches: LunaparkBatches, foliageScale: number): void {
  const { postSizeM, postHeightM, capM, postColor, capColor, attachY, sagM } = LIGHT_STRING;
  for (const post of LIGHT_POSTS) {
    batches.flat.add(
      block({
        size: { x: postSizeM, y: postHeightM, z: postSizeM },
        at: { x: post.x, y: GROUND_Y + postHeightM * HALF, z: post.z },
        surface: null,
        color: postColor,
        omit: ["ny"],
      }),
    );
    batches.flat.add(
      block({
        size: { x: capM, y: capM, z: capM },
        at: { x: post.x, y: GROUND_Y + postHeightM + capM * HALF, z: post.z },
        surface: null,
        color: capColor,
      }),
    );
  }
  let counter = 0;
  for (const string of LIGHT_STRINGS) {
    if (!isBuilt(string.essential, foliageScale)) continue;
    const from = LIGHT_POSTS.find((post) => post.id === string.from);
    const to = LIGHT_POSTS.find((post) => post.id === string.to);
    if (!from || !to) continue;
    const length = Math.hypot(to.x - from.x, to.z - from.z);
    const steps = Math.max(2, Math.round(length / LIGHT_STRING.bulbSpacingM));
    const point = (i: number) => {
      const t = i / steps;
      return {
        x: from.x + (to.x - from.x) * t,
        y: GROUND_Y + attachY - sagM * PARABOLA_PEAK * t * (1 - t),
        z: from.z + (to.z - from.z) * t,
      };
    };
    for (let i = 0; i < steps; i += 1) {
      batches.flat.add(beam(point(i), point(i + 1), LIGHT_STRING.wireM, LIGHT_STRING.wireColor));
    }
    for (let i = 1; i < steps; i += 1) {
      const at = point(i);
      batches.bulbs.add(
        bulb(
          { x: at.x, y: at.y - LIGHT_STRING.bulbRadiusM, z: at.z },
          LIGHT_STRING.bulbRadiusM,
          BULB_COLORS[counter % BULB_COLORS.length] ?? BULB_COLORS[0],
        ),
      );
      counter += 1;
    }
  }
}

/** The benches beside the path: the square's bench, turned to face it (always built: they are sat on). */
export function addBenches(batches: LunaparkBatches): void {
  for (const bench of LUNAPARK_BENCHES) {
    const matrix = instanceMatrix({ x: bench.x, y: GROUND_Y, z: bench.z }, bench.yawDeg);
    for (const part of benchParts()) batches.timber.add(part, matrix);
  }
}
