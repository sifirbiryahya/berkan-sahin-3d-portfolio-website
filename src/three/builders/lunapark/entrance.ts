import type { BufferGeometry } from "three";

import {
  BULB_COLORS,
  LANTERN,
  LIGHT_POSTS,
  LIGHT_STRING,
  LIGHT_STRINGS,
  LUNAPARK_ARCH,
  LUNAPARK_BENCHES,
  LUNAPARK_BIN_SOLID_M,
  LUNAPARK_BIN_STAND_IN,
  LUNAPARK_BINS,
  LUNAPARK_LANTERNS,
} from "@/config/lunapark/decor";
import { DISTRICT_MODELS } from "@/config/models";
import { GROUND_Y } from "@/config/world";

import { instanceMatrix } from "@/three/geometry/instantiate";
import type { ModelSet } from "@/three/models/modelSet";

import { isBuilt } from "../park/decor";
import { addBench, addModel } from "../parts/districtModels";
import { block } from "../parts/style";
import type { LunaparkBatches } from "./batches";
import { beam, bulb, tierSign, wire } from "./parts";

const HALF = 1 / 2;
/** A parabola `4 t (1 - t)` is 1 at its middle: the sag of a string is `sagM` there. */
const PARABOLA_PEAK = 4;

function bulbColor(index: number): string {
  return BULB_COLORS[index % BULB_COLORS.length] ?? BULB_COLORS[0];
}

/**
 * One lattice mast of the arch: a stone foot, four legs, rungs and slanted braces, a brass cap, a
 * line of bulbs. The low tier has the rungs only, as wires.
 */
function addMast(batches: LunaparkBatches, x: number, z: number, foliageScale: number): void {
  const { postHeightM, mast, foot, cap, colors, mastBulbs } = LUNAPARK_ARCH;
  const half = mast.mastM * HALF;
  const bottom = GROUND_Y + foot.heightM;
  const top = GROUND_Y + postHeightM;
  batches.flat.add(
    block({
      size: { x: foot.sizeM, y: foot.heightM, z: foot.sizeM },
      at: { x, y: GROUND_Y + foot.heightM * HALF, z },
      surface: null,
      color: colors.foot,
      omit: ["ny"],
    }),
  );
  const corners = [
    { x: x - half, z: z + half },
    { x: x + half, z: z + half },
    { x: x + half, z: z - half },
    { x: x - half, z: z - half },
  ] as const;
  for (const corner of corners) {
    batches.flat.add(beam({ ...corner, y: bottom }, { ...corner, y: top }, mast.legM, colors.post));
  }
  const bays = Math.round((top - bottom) / mast.bayM);
  const bayM = (top - bottom) / bays;
  const full = isBuilt(false, foliageScale);
  const rung = full ? beam : wire;
  for (let bay = 0; bay < bays; bay += 1) {
    const low = bottom + bay * bayM;
    corners.forEach((corner, index) => {
      const next = corners[(index + 1) % corners.length] ?? corner;
      if (full) {
        // The braces zigzag: each bay leans the other way.
        const [from, to] = bay % 2 === 0 ? [corner, next] : [next, corner];
        batches.flat.add(
          beam({ ...from, y: low }, { ...to, y: low + bayM }, mast.braceM, colors.brace),
        );
      }
      batches.flat.add(
        rung({ ...corner, y: low + bayM }, { ...next, y: low + bayM }, mast.braceM, colors.post),
      );
    });
  }
  batches.metal.add(
    block({
      size: { x: cap.sizeM, y: cap.heightM, z: cap.sizeM },
      at: { x, y: top + cap.heightM * HALF, z },
      surface: null,
      color: colors.cap,
    }),
  );
  const count = Math.floor((top - bottom) / mastBulbs.spacingM);
  for (let i = 1; i <= count; i += 1) {
    const at = { x, y: bottom + i * mastBulbs.spacingM, z: z + half + mastBulbs.liftM };
    batches.bulbs.add(bulb(at, mastBulbs.radiusM, bulbColor(i)));
  }
}

/**
 * The entrance arch on the north gate: two tall lattice masts, the dark board between them and
 * "LUNAPARK" in bulbs with a frame of bulbs round it, on the board's south face; on its north face
 * too, except on the low tier.
 */
export function addArch(batches: LunaparkBatches, foliageScale: number): void {
  const { x, z, postOffsetX, board, colors, frame, sign } = LUNAPARK_ARCH;
  for (const side of [-1, 1]) addMast(batches, x + side * postOffsetX, z, foliageScale);
  const boardY = GROUND_Y + board.bottomY + board.height * HALF;
  batches.flat.add(
    block({
      size: { x: board.width, y: board.height, z: board.thickness },
      at: { x, y: boardY, z },
      surface: null,
      color: colors.board,
    }),
  );
  const lift = board.thickness * HALF + LUNAPARK_ARCH.bulbLiftM;
  const faces = isBuilt(false, foliageScale) ? ([1, -1] as const) : ([1] as const);
  const halfWidth = board.width * HALF - frame.insetM;
  const halfHeight = board.height * HALF - frame.insetM;
  const across = Math.max(1, Math.round((halfWidth * 2) / frame.spacingM));
  const up = Math.max(1, Math.round((halfHeight * 2) / frame.spacingM));
  for (const face of faces) {
    const facing = face > 0 ? "south" : "north";
    const faceZ = z + face * lift;
    for (const part of tierSign(sign, { x, y: boardY, z: faceZ }, foliageScale, facing)) {
      batches.bulbs.add(part);
    }
    let counter = 0;
    const frameBulb = (bx: number, by: number) => {
      batches.bulbs.add(bulb({ x: bx, y: by, z: faceZ }, frame.radiusM, bulbColor(counter)));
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
}

/** The litter bins (the Coaster Kit's bin; without it a square post, so its obstacle is visible). */
export function addBins(batches: LunaparkBatches, models?: ModelSet): void {
  // The square that fits in the bin's solid circle.
  const side = LUNAPARK_BIN_SOLID_M * Math.SQRT2;
  const { heightM, color } = LUNAPARK_BIN_STAND_IN;
  for (const bin of LUNAPARK_BINS) {
    if (models?.has(DISTRICT_MODELS.bin)) {
      const matrix = instanceMatrix({ x: bin.x, y: GROUND_Y, z: bin.z });
      addModel(batches.flat, models, DISTRICT_MODELS.bin, matrix);
      continue;
    }
    batches.flat.add(
      block({
        size: { x: side, y: heightM, z: side },
        at: { x: bin.x, y: GROUND_Y + heightM * HALF, z: bin.z },
        surface: null,
        color,
        omit: ["ny"],
      }),
    );
  }
}

/**
 * The posts and the strings of bulbs between them (the low tier hangs only the essential strings, on
 * a wire with fewer bends).
 */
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
    const full = isBuilt(false, foliageScale);
    const line = full ? beam : wire;
    const stride = full ? 1 : LIGHT_STRING.lowBulbsPerBend;
    for (let i = 0; i < steps; i += stride) {
      const end = Math.min(i + stride, steps);
      batches.flat.add(line(point(i), point(end), LIGHT_STRING.wireM, LIGHT_STRING.wireColor));
    }
    for (let i = 1; i < steps; i += 1) {
      const at = point(i);
      batches.bulbs.add(
        bulb(
          { x: at.x, y: at.y - LIGHT_STRING.bulbRadiusM, z: at.z },
          LIGHT_STRING.bulbRadiusM,
          bulbColor(counter),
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

/** The lantern's cage: corner rods, a rod down the middle of each face and a band round them (wires: their ends are hidden in the cap and the post's top). */
function cage(x: number, fromY: number, z: number): BufferGeometry[] {
  const { cageM, cageHeightM, rodM, colors } = LANTERN;
  const reach = cageM * HALF;
  const rod = (dx: number, dz: number) =>
    wire(
      { x: x + dx * reach, y: fromY, z: z + dz * reach },
      { x: x + dx * reach, y: fromY + cageHeightM, z: z + dz * reach },
      rodM,
      colors.cage,
    );
  const middle = fromY + cageHeightM * HALF;
  const corners = [
    { x: x - reach, y: middle, z: z - reach },
    { x: x + reach, y: middle, z: z - reach },
    { x: x + reach, y: middle, z: z + reach },
    { x: x - reach, y: middle, z: z + reach },
  ];
  const band = corners.map((corner, index) =>
    wire(corner, corners[(index + 1) % corners.length] ?? corner, rodM, colors.cage),
  );
  const posts = [-1, 0, 1].flatMap((dx) =>
    [-1, 0, 1].filter((dz) => dx !== 0 || dz !== 0).map((dz) => rod(dx, dz)),
  );
  return [...posts, ...band];
}

/**
 * The standing lanterns: a brass foot, a chrome post, a brass cage under a brass cap and a small
 * amber bulb inside (it glows at night with the other bulbs).
 */
export function addLanterns(batches: LunaparkBatches): void {
  const { footM, footHeightM, postM, postHeightM, cageHeightM, capM, capHeightM, colors } = LANTERN;
  for (const { x, z } of LUNAPARK_LANTERNS) {
    const postTop = GROUND_Y + footHeightM + postHeightM;
    batches.metal.add(
      block({
        size: { x: footM, y: footHeightM, z: footM },
        at: { x, y: GROUND_Y + footHeightM * HALF, z },
        surface: null,
        color: colors.foot,
        omit: ["ny"],
      }),
    );
    batches.metal.add(
      beam({ x, y: GROUND_Y + footHeightM, z }, { x, y: postTop, z }, postM, colors.post),
    );
    for (const part of cage(x, postTop, z)) batches.metal.add(part);
    batches.metal.add(
      block({
        size: { x: capM, y: capHeightM, z: capM },
        at: { x, y: postTop + cageHeightM + capHeightM * HALF, z },
        surface: null,
        color: colors.cap,
      }),
    );
    batches.bulbs.add(
      bulb({ x, y: postTop + cageHeightM * HALF, z }, LANTERN.bulbRadiusM, LANTERN.bulbColor),
    );
  }
}
