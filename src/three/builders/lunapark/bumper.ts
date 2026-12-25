import { Matrix4 } from "three";

import {
  BUMPER_AREA,
  BUMPER_ARENA,
  BUMPER_COLORS,
  BUMPER_FOOTPRINT,
  BUMPER_SIGN_POSTS_X,
  bumperCarBoxes,
} from "@/config/lunapark/bumper";
import type { GroundBox } from "@/config/districts/types";
import { FAIR_MODELS } from "@/config/models";
import { GROUND_Y } from "@/config/world";

import type { ModelSet } from "@/three/models/modelSet";

import { block } from "../parts/style";
import type { LunaparkBatches } from "./batches";
import { addFairModel } from "./fairModels";
import { beam, bulb, lowScaled, scaledSign, tierSign, turnedBox } from "./parts";

const HALF = 1 / 2;
const NO_TURN = { x: 0, y: 0, z: 0 } as const;

const middle = (from: number, to: number): number => (from + to) * HALF;

/** The steel plates of the floor, two shades in turn. */
function addFloor(batches: LunaparkBatches): void {
  const { plateM, heightM, colors } = BUMPER_ARENA.floor;
  const { minX, maxX, minZ, maxZ } = BUMPER_AREA;
  const columns = Math.round((maxX - minX) / plateM.x);
  const rows = Math.round((maxZ - minZ) / plateM.z);
  const width = (maxX - minX) / columns;
  const depth = (maxZ - minZ) / rows;
  for (let column = 0; column < columns; column += 1) {
    for (let row = 0; row < rows; row += 1) {
      batches.flat.add(
        block({
          size: { x: width, y: heightM, z: depth },
          at: {
            x: minX + (column + HALF) * width,
            y: GROUND_Y + heightM * HALF,
            z: minZ + (row + HALF) * depth,
          },
          surface: null,
          color: colors[(column + row) % colors.length] ?? colors[0],
          omit: ["ny", "px", "nx", "pz", "nz"],
        }),
      );
    }
  }
}

/** The four sides of the wall: the long ones reach over the corners. */
function wallSides(): GroundBox[] {
  const outer = BUMPER_FOOTPRINT;
  const inner = BUMPER_AREA;
  return [
    { minX: outer.minX, maxX: outer.maxX, minZ: outer.minZ, maxZ: inner.minZ },
    { minX: outer.minX, maxX: outer.maxX, minZ: inner.maxZ, maxZ: outer.maxZ },
    { minX: outer.minX, maxX: inner.minX, minZ: inner.minZ, maxZ: inner.maxZ },
    { minX: inner.maxX, maxX: outer.maxX, minZ: inner.minZ, maxZ: inner.maxZ },
  ];
}

/** The rubber wall in its layers, with a row of bulbs along the top. Returns the height of its top. */
function addWall(batches: LunaparkBatches, foliageScale: number): number {
  const { layers, bulbs } = BUMPER_ARENA.wall;
  let bottom = GROUND_Y;
  for (const { heightM, insetM, color } of layers) {
    for (const { minX, maxX, minZ, maxZ } of wallSides()) {
      batches.flat.add(
        block({
          size: { x: maxX - minX - insetM * 2, y: heightM, z: maxZ - minZ - insetM * 2 },
          at: { x: middle(minX, maxX), y: bottom + heightM * HALF, z: middle(minZ, maxZ) },
          surface: null,
          color,
          omit: ["ny"],
        }),
      );
    }
    bottom += heightM;
  }
  const spacingM = foliageScale < 1 ? bulbs.lowSpacingM : bulbs.spacingM;
  const { gate } = BUMPER_ARENA;
  for (const side of wallSides()) {
    const alongX = side.maxX - side.minX > side.maxZ - side.minZ;
    const from = alongX ? side.minX : side.minZ;
    const to = alongX ? side.maxX : side.maxZ;
    const count = Math.round((to - from) / spacingM);
    for (let index = 0; index < count; index += 1) {
      const at = from + ((index + HALF) * (to - from)) / count;
      // None in the gate, where the visitor steps over.
      const atGate = !alongX && side.minX >= BUMPER_AREA.maxX;
      if (atGate && Math.abs(at - gate.z) < gate.widthM * HALF) continue;
      batches.bulbs.add(
        bulb(
          {
            x: alongX ? at : middle(side.minX, side.maxX),
            y: bottom + bulbs.liftM,
            z: alongX ? middle(side.minZ, side.maxZ) : at,
          },
          bulbs.radiusM,
          BUMPER_ARENA.sign.color,
        ),
      );
    }
  }
  return bottom;
}

/** The way in: a pale step on the wall between two posts with a lamp each. */
function addGate(batches: LunaparkBatches, wallTop: number): void {
  const { z, widthM, post, cap, lamp, step } = BUMPER_ARENA.gate;
  const x = middle(BUMPER_AREA.maxX, BUMPER_FOOTPRINT.maxX);
  const { thicknessM } = BUMPER_ARENA.wall;
  batches.flat.add(
    block({
      size: { x: thicknessM + post.sizeM, y: step.heightM, z: widthM },
      at: { x, y: wallTop, z },
      surface: null,
      color: step.color,
    }),
  );
  for (const side of [-1, 1]) {
    const at = { x, y: GROUND_Y, z: z + side * (widthM + post.sizeM) * HALF };
    const top = { ...at, y: GROUND_Y + post.heightM };
    batches.flat.add(beam(at, top, post.sizeM, post.color));
    batches.metal.add(beam(top, { ...top, y: top.y + cap.heightM }, cap.sizeM, cap.color));
    batches.bulbs.add(
      bulb({ ...top, y: top.y + cap.heightM + lamp.radiusM }, lamp.radiusM, lamp.color),
    );
  }
}

/** The name in bulbs on a board between two posts over the north wall. */
function addSign(batches: LunaparkBatches, foliageScale: number): void {
  const { sign, signBoard } = BUMPER_ARENA;
  const { center, thickness, bulbLiftM, trimM, postM, colors } = signBoard;
  const scale = lowScaled(foliageScale, BUMPER_ARENA.signLowScale);
  const width = signBoard.width * scale;
  const height = signBoard.height * scale;
  batches.flat.add(
    block({
      size: { x: width, y: height, z: thickness },
      at: center,
      surface: null,
      color: colors.board,
    }),
  );
  const top = center.y + height * HALF;
  for (const y of [center.y - height * HALF, top]) {
    batches.metal.add(
      block({
        size: { x: width + trimM, y: trimM, z: thickness + trimM },
        at: { ...center, y },
        surface: null,
        color: colors.trim,
      }),
    );
  }
  const z = center.z - (thickness + postM) * HALF;
  for (const x of BUMPER_SIGN_POSTS_X) {
    batches.flat.add(beam({ x, y: GROUND_Y, z }, { x, y: top, z }, postM, colors.post));
  }
  const face = { ...center, z: center.z + thickness * HALF + bulbLiftM };
  for (const part of tierSign(scaledSign(sign, scale), face, foliageScale)) {
    batches.bulbs.add(part);
  }
}

/** The bumper cars' arena, standing (`config/lunapark/bumper.ts`): the floor, the wall, the gate and the sign. */
export function addBumperArena(batches: LunaparkBatches, foliageScale: number): void {
  addFloor(batches);
  addGate(batches, addWall(batches, foliageScale));
  addSign(batches, foliageScale);
}

/** A bumper car of each colour (in its own frame, the nose to +z): the model, or a car of boxes. */
export function addBumperCars(batches: LunaparkBatches, models?: ModelSet): void {
  for (const color of BUMPER_COLORS) {
    const batch = batches.bumpers[color];
    if (addFairModel(batch, models, FAIR_MODELS.bumperCars[color], new Matrix4())) continue;
    for (const box of bumperCarBoxes(color)) {
      batch.flat.add(turnedBox(box.size, box.at, box.turn ?? NO_TURN, box.color));
    }
  }
}
