import { Group, type Matrix4 } from "three";

import {
  MONKEY_BARS,
  PARK_NAMES,
  SANDBOX,
  SEESAW,
  SEESAW_REST_TILT,
  SLIDE,
  SPRING_RIDER,
  SWING_SET,
  TOWER,
  playgroundDetail,
  swingSeatOffsets,
  type ParkItem,
  type PlaygroundDetail,
} from "@/config/park";
import { degToRad } from "@/lib/geometry";

import { instanceMatrix } from "@/three/geometry/instantiate";
import type { MaterialSet } from "@/three/materials/createMaterialSet";

import { climbingTowerParts } from "../playground/climbingTower";
import { monkeyBarsParts } from "../playground/monkeyBars";
import type { PlaygroundParts } from "../playground/parts";
import { sandboxParts } from "../playground/sandbox";
import { seesawBaseParts, seesawPlankParts } from "../playground/seesaw";
import { slideParts } from "../playground/slide";
import { springRiderParts } from "../playground/springRider";
import { swingFrameParts, swingSeatParts } from "../playground/swingSet";
import { movingMesh, type ParkBatches } from "./batches";

/** The matrix that puts an item's own frame into the world. */
function itemMatrix(item: ParkItem): Matrix4 {
  return instanceMatrix({ x: item.at.x, y: 0, z: item.at.z }, item.yawDeg);
}

/** Adds the parts of an item (built in its own frame) to the batches, placed in the world. */
function addItem(batches: ParkBatches, parts: PlaygroundParts, item: ParkItem): void {
  const matrix = itemMatrix(item);
  for (const part of parts.wood) batches.timber.add(part, matrix);
  for (const part of parts.paint) batches.flat.add(part, matrix);
  for (const part of parts.metal) batches.metal.add(part, matrix);
}

/** An empty object standing where an item stands (the parent of its moving parts). */
function itemFrame(item: ParkItem): Group {
  const frame = new Group();
  frame.position.set(item.at.x, 0, item.at.z);
  frame.rotation.y = degToRad(item.yawDeg);
  return frame;
}

/** The fixed frame of the swing set. */
export function addSwingFrame(batches: ParkBatches, foliageScale: number): void {
  addItem(batches, swingFrameParts(playgroundDetail(foliageScale)), SWING_SET.item);
}

/** The slide and the climbing tower beside its platform. */
export function addSlideAndTower(batches: ParkBatches, foliageScale: number): void {
  const detail = playgroundDetail(foliageScale);
  addItem(batches, slideParts(detail), SLIDE.item);
  addItem(batches, climbingTowerParts(detail), TOWER.item);
}

export function addMonkeyBars(batches: ParkBatches, foliageScale: number): void {
  addItem(batches, monkeyBarsParts(playgroundDetail(foliageScale)), MONKEY_BARS.item);
}

/** The seesaw's fulcrum, the two spring riders and the sandbox (the plank is a moving part). */
export function addSeesawAndSandbox(batches: ParkBatches, foliageScale: number): void {
  addItem(batches, seesawBaseParts(playgroundDetail(foliageScale)), SEESAW.item);
  SPRING_RIDER.items.forEach((item, index) => {
    addItem(
      batches,
      springRiderParts(SPRING_RIDER.colors[index % SPRING_RIDER.colors.length] ?? ""),
      item,
    );
  });
  addItem(batches, sandboxParts(), SANDBOX.item);
}

/**
 * The moving parts, each on a named pivot (the animation and the rides find them by name): one
 * seat per swing (hanging from the beam) and the seesaw's plank (turning on its fulcrum, at rest
 * tilted with one end on the ground). The frames carry the items' places and turns; the pivots
 * carry the swing, the tilt.
 */
export function createMovers(mats: MaterialSet, foliageScale: number): Group[] {
  const detail: PlaygroundDetail = playgroundDetail(foliageScale);
  const swings = itemFrame(SWING_SET.item);
  swingSeatOffsets().forEach((x, index) => {
    const pivot = new Group();
    pivot.name = PARK_NAMES.swingSeat(index);
    pivot.position.set(x, SWING_SET.beamHeight, 0);
    pivot.add(movingMesh(`${pivot.name}:mesh`, swingSeatParts(detail), mats));
    swings.add(pivot);
  });

  const seesaw = itemFrame(SEESAW.item);
  const plank = new Group();
  plank.name = PARK_NAMES.seesawPlank;
  plank.position.set(0, SEESAW.pivotHeight, 0);
  plank.rotation.z = SEESAW_REST_TILT;
  plank.add(movingMesh(`${plank.name}:mesh`, seesawPlankParts(), mats));
  seesaw.add(plank);
  return [swings, seesaw];
}
