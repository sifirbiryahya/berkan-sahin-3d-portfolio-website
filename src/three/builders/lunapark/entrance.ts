import { DISTRICT_MODELS } from "@/config/models";
import {
  BULB_COLORS,
  LIGHT_POSTS,
  LIGHT_STRING,
  LIGHT_STRINGS,
  LUNAPARK_ARCH,
  LUNAPARK_ARCH_MODEL,
  LUNAPARK_BENCHES,
  LUNAPARK_BIN_SOLID_M,
  LUNAPARK_BINS,
  LUNAPARK_FALLBACK,
  LUNAPARK_QUEUE,
  LUNAPARK_QUEUE_FOOTPRINT,
  LUNAPARK_STALL_FOOTPRINT,
  LUNAPARK_STALLS,
  TICKET_BOOTH,
} from "@/config/lunapark/decor";
import { GROUND_Y } from "@/config/world";

import { instanceMatrix } from "@/three/geometry/instantiate";
import type { ModelSet } from "@/three/models/modelSet";

import { isBuilt } from "../park/decor";
import { addBench, addModel } from "../parts/districtModels";
import { block } from "../parts/style";
import type { LunaparkBatches } from "./batches";
import { beam, bulb, signBulbs } from "./parts";

const HALF = 1 / 2;
/** A parabola `4 t (1 - t)` is 1 at its middle: the sag of a string is `sagM` there. */
const PARABOLA_PEAK = 4;

/**
 * The entrance arch on the north gate and the sign "LUNAPARK" in bulbs on a dark board. With the
 * baked gatehouse (`models`, stage 15E) the two posts are the gatehouse's buildings and the board
 * stands in front of it at the height of its bridge; without it the arch is two posts with gold caps
 * and the board between them, and a box of each building's footprint stands where its obstacle is. The sign faces south, a line of coloured bulbs frames the board.
 */
export function addArch(batches: LunaparkBatches, models?: ModelSet): void {
  const { x, z, postOffsetX, postSizeM, postHeightM, board, cap, colors, frame } = LUNAPARK_ARCH;
  const entrance = DISTRICT_MODELS.lunapark.entrance;
  const modelled = models?.has(entrance) === true;
  if (models && modelled) {
    addModel(
      batches.flat,
      models,
      entrance,
      instanceMatrix({ x, y: GROUND_Y, z: LUNAPARK_ARCH_MODEL.z }),
    );
  } else {
    const building = LUNAPARK_ARCH_MODEL;
    for (const side of [-1, 1]) {
      // The gatehouse's two buildings are solid obstacles whether or not the model is there: without
      // it a box of their footprint stands in their place, the posts of the arch inside it.
      batches.flat.add(
        block({
          size: {
            x: building.buildingWidthM,
            y: LUNAPARK_FALLBACK.arch.heightM,
            z: building.buildingDepthM,
          },
          at: {
            x: x + side * building.buildingOffsetX,
            y: GROUND_Y + LUNAPARK_FALLBACK.arch.heightM * HALF,
            z: building.z,
          },
          surface: null,
          color: LUNAPARK_FALLBACK.arch.color,
          omit: ["ny"],
        }),
      );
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
  }
  const boardZ = modelled ? LUNAPARK_ARCH_MODEL.board.z : z;
  const boardBottom = modelled ? LUNAPARK_ARCH_MODEL.board.bottomY : board.bottomY;
  const boardY = boardBottom + board.height * HALF;
  batches.flat.add(
    block({
      size: { x: board.width, y: board.height, z: board.thickness },
      at: { x, y: boardY, z: boardZ },
      surface: null,
      color: colors.board,
    }),
  );
  const faceZ = boardZ + board.thickness * HALF + LUNAPARK_ARCH.bulbLiftM;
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
 * The ticket booth just inside the gate. With the baked information stall (`models`) it is that
 * model, its counter towards the path; without it a box with a red roof, a counter and a window on
 * the side that faces the path, and "BİLET" in bulbs on a board on the roof.
 */
export function addBooth(batches: LunaparkBatches, models?: ModelSet): void {
  const { x, z, footprint, wallHeightM, roofOverhangM, roofM, counter, board, colors } =
    TICKET_BOOTH;
  const booth = DISTRICT_MODELS.lunapark.booth;
  if (models?.has(booth)) {
    addModel(
      batches.flat,
      models,
      booth,
      instanceMatrix({ x, y: GROUND_Y, z }, TICKET_BOOTH.yawDeg),
    );
    return;
  }
  batches.flat.add(
    block({
      size: { x: footprint.alongX, y: wallHeightM, z: footprint.alongZ },
      at: { x, y: GROUND_Y + wallHeightM * HALF, z },
      surface: null,
      color: colors.wall,
      omit: ["ny"],
    }),
  );
  batches.flat.add(
    block({
      size: {
        x: footprint.alongX + roofOverhangM * 2,
        y: roofM,
        z: footprint.alongZ + roofOverhangM * 2,
      },
      at: { x, y: GROUND_Y + wallHeightM + roofM * HALF, z },
      surface: null,
      color: colors.roof,
    }),
  );
  const side = x + TICKET_BOOTH.facing * footprint.alongX * HALF;
  batches.flat.add(
    block({
      size: {
        x: TICKET_BOOTH.window.thickness,
        y: TICKET_BOOTH.window.height,
        z: TICKET_BOOTH.window.length,
      },
      at: { x: side, y: GROUND_Y + counter.height + TICKET_BOOTH.window.offsetY, z },
      surface: null,
      color: TICKET_BOOTH.window.color,
    }),
  );
  batches.timber.add(
    block({
      size: { x: counter.depth, y: counter.thickness, z: counter.length },
      at: {
        x: side + TICKET_BOOTH.facing * counter.depth * HALF,
        y: GROUND_Y + counter.height,
        z,
      },
      surface: "timber",
      color: colors.counter,
    }),
  );
  const boardY = GROUND_Y + wallHeightM + roofM + board.height * HALF;
  const boardZ = z + footprint.alongZ * HALF + roofOverhangM - board.thickness * HALF;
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

/**
 * The food and drinks stalls, the litter bins and the queue barriers that fill the south half (the
 * Coaster Kit models of stage 15E, `models`). Each one that has no model is drawn as a plain box of
 * its solid footprint (`LUNAPARK_FALLBACK`), so its obstacle on the navigation grid is always visible.
 */
export function addStalls(batches: LunaparkBatches, models?: ModelSet): void {
  const ids = DISTRICT_MODELS.lunapark;
  const fallback = LUNAPARK_FALLBACK;
  for (const stall of LUNAPARK_STALLS) {
    const id = stall.kind === "food" ? ids.stallFood : ids.stallDrinks;
    if (models?.has(id)) {
      addModel(
        batches.flat,
        models,
        id,
        instanceMatrix({ x: stall.x, y: GROUND_Y, z: stall.z }, stall.yawDeg),
      );
    } else {
      // A stall faces east or west, so its footprint is wider along x than along z.
      batches.flat.add(
        block({
          size: {
            x: LUNAPARK_STALL_FOOTPRINT.alongX,
            y: fallback.stall.heightM,
            z: LUNAPARK_STALL_FOOTPRINT.alongZ,
          },
          at: { x: stall.x, y: GROUND_Y + fallback.stall.heightM * HALF, z: stall.z },
          surface: null,
          color: fallback.stall.colors[stall.kind],
          omit: ["ny"],
        }),
      );
    }
  }
  for (const bin of LUNAPARK_BINS) {
    if (models?.has(DISTRICT_MODELS.bin)) {
      addModel(
        batches.flat,
        models,
        DISTRICT_MODELS.bin,
        instanceMatrix({ x: bin.x, y: GROUND_Y, z: bin.z }),
      );
    } else {
      const side = LUNAPARK_BIN_SOLID_M * 2;
      batches.flat.add(
        block({
          size: { x: side, y: fallback.bin.heightM, z: side },
          at: { x: bin.x, y: GROUND_Y + fallback.bin.heightM * HALF, z: bin.z },
          surface: null,
          color: fallback.bin.color,
          omit: ["ny"],
        }),
      );
    }
  }
  for (const piece of LUNAPARK_QUEUE) {
    if (models?.has(ids.queueStraight)) {
      addModel(
        batches.flat,
        models,
        ids.queueStraight,
        instanceMatrix({ x: piece.x, y: GROUND_Y, z: piece.z }),
      );
    } else {
      batches.flat.add(
        block({
          size: {
            x: LUNAPARK_QUEUE_FOOTPRINT.length,
            y: fallback.queue.heightM,
            z: LUNAPARK_QUEUE_FOOTPRINT.width,
          },
          at: { x: piece.x, y: GROUND_Y + fallback.queue.heightM * HALF, z: piece.z },
          surface: null,
          color: fallback.queue.color,
          omit: ["ny"],
        }),
      );
    }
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
export function addBenches(batches: LunaparkBatches, models?: ModelSet): void {
  for (const bench of LUNAPARK_BENCHES) {
    addBench(
      batches,
      models,
      instanceMatrix({ x: bench.x, y: GROUND_Y, z: bench.z }, bench.yawDeg),
    );
  }
}
