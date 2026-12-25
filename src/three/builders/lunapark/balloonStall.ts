import {
  Color,
  DynamicDrawUsage,
  InstancedMesh,
  Matrix4,
  type Mesh,
  type BufferGeometry,
  type Group,
  type Material,
  Sphere,
  Vector3,
} from "three";

import { BALLOON_COUNT, BALLOON_RULES, balloonColor } from "@/config/lunapark/balloonRules";
import {
  BALLOON_BEARS,
  BALLOON_CLICK,
  BALLOON_LEFT_X,
  BALLOON_SIGN,
  BALLOON_STALL,
  BALLOON_WALL,
  BEAR_STAND_IN_COLORS,
  bearBoxes,
} from "@/config/lunapark/balloonStall";
import { LUNAPARK_NAMES } from "@/config/lunapark/names";
import { FAIR_MODELS } from "@/config/models";
import { GROUND_Y } from "@/config/world";
import type { Vec3 } from "@/lib/geometry";

import { paint } from "@/three/geometry/attributes";
import { instanceMatrix } from "@/three/geometry/instantiate";
import { icosphereGeometry, place } from "@/three/geometry/shapes";
import type { MaterialSet } from "@/three/materials/createMaterialSet";
import type { ModelSet } from "@/three/models/modelSet";

import { DISTRICT_DETAIL_FLAG } from "../contract";
import { block } from "../parts/style";
import type { LunaparkBatches } from "./batches";
import { addFairModel, type ModelBatches } from "./fairModels";
import { beam, boardBulb, lowScaled, scaledSign, tierSign, turnedBox } from "./parts";

const HALF = 1 / 2;
const NO_TURN = { x: 0, y: 0, z: 0 } as const;

const STALL = instanceMatrix(
  { x: BALLOON_STALL.x, y: GROUND_Y, z: BALLOON_STALL.z },
  BALLOON_STALL.yawDeg,
);

/** A part made in the stall's frame, moved to where the stall stands. */
function atStall(geometry: BufferGeometry): BufferGeometry {
  return geometry.applyMatrix4(STALL);
}

function plainBox(size: Vec3, at: Vec3, color: string): BufferGeometry {
  return atStall(block({ size, at, surface: null, color }));
}

/** The lamps of the board: bulbs along its frame. */
function addFrameBulbs(batches: LunaparkBatches): void {
  const { center, size, bulbs } = BALLOON_WALL.board;
  const z = center.z + size.z * HALF + bulbs.liftM;
  for (let column = 0; column < bulbs.across; column += 1) {
    for (let row = 0; row < bulbs.up; row += 1) {
      const inner = column > 0 && column < bulbs.across - 1 && row > 0 && row < bulbs.up - 1;
      if (inner) continue;
      const at = {
        x: center.x + size.x * (column / (bulbs.across - 1) - HALF),
        y: center.y + size.y * (row / (bulbs.up - 1) - HALF),
        z,
      };
      batches.bulbs.add(atStall(boardBulb(at, bulbs.radiusM, bulbs.color)));
    }
  }
}

/** Paints the lamplight's light and shade into a balloon's colours (its material is unlit). */
function shadeBalloon(geometry: BufferGeometry): void {
  const { from, darkest } = BALLOON_WALL.balloon.shade;
  const light = new Vector3(from.x, from.y, from.z).normalize();
  const normals = geometry.getAttribute("normal");
  const colors = geometry.getAttribute("color");
  const normal = new Vector3();
  for (let index = 0; index < colors.count; index += 1) {
    const facing = (normal.fromBufferAttribute(normals, index).dot(light) + 1) * HALF;
    const shade = darkest + (1 - darkest) * facing;
    colors.setXYZ(
      index,
      colors.getX(index) * shade,
      colors.getY(index) * shade,
      colors.getZ(index) * shade,
    );
  }
}

/** The dark board on the back wall with its brass frame, and the sign on the awning. */
function addBoards(batches: LunaparkBatches, foliageScale: number): void {
  const { board } = BALLOON_WALL;
  const { sign, board: signBoard, trim, bulbLiftM, lowScale, lowLiftM } = BALLOON_SIGN;
  const scale = lowScaled(foliageScale, lowScale);
  const center = {
    ...signBoard.center,
    y: signBoard.center.y + (foliageScale < 1 ? lowLiftM : 0),
  };
  const named = {
    ...signBoard,
    center,
    size: { ...signBoard.size, x: signBoard.size.x * scale, y: signBoard.size.y * scale },
  };
  for (const [{ center, size, color }, edge] of [
    [board, board.frame],
    [named, trim],
  ] as const) {
    batches.flat.add(plainBox(size, center, color));
    const { x, y, z } = center;
    const right = size.x * HALF;
    const top = size.y * HALF;
    const corners = [
      { x: x - right, y: y - top, z },
      { x: x + right, y: y - top, z },
      { x: x + right, y: y + top, z },
      { x: x - right, y: y + top, z },
    ];
    corners.forEach((corner, index) => {
      const next = corners[(index + 1) % corners.length];
      if (next) batches.metal.add(atStall(beam(corner, next, edge.sizeM, edge.color)));
    });
  }
  addFrameBulbs(batches);
  const face = { ...center, z: center.z + signBoard.size.z * HALF + bulbLiftM };
  for (const part of tierSign(scaledSign(sign, scale), face, foliageScale)) {
    batches.bulbs.add(atStall(part));
  }
}

function addBear(
  batches: ModelBatches,
  models: ModelSet | undefined,
  bear: keyof typeof FAIR_MODELS.bears,
  matrix: Matrix4,
): void {
  if (addFairModel(batches, models, FAIR_MODELS.bears[bear], matrix)) return;
  for (const { size, at, color } of bearBoxes(BEAR_STAND_IN_COLORS[bear])) {
    batches.flat.add(turnedBox(size, at, NO_TURN, color).applyMatrix4(matrix));
  }
}

/**
 * The balloon game's stall (`config/lunapark/balloonStall.ts`), beside the stall's own model: what
 * stands (the board, the sign, the bears on the counter) joins the fun fair's meshes; one balloon
 * and one bear are kept to be drawn as instances.
 */
export function addBalloonStall(
  batches: LunaparkBatches,
  foliageScale: number,
  models?: ModelSet,
): void {
  addBoards(batches, foliageScale);
  for (const { bear, at, yawDeg, scale } of BALLOON_BEARS.shown) {
    addBear(batches, models, bear, instanceMatrix(at, yawDeg, scale).premultiply(STALL));
  }
  addBear(batches.prize, models, "brown", new Matrix4());
  if (addFairModel(batches.balloon, models, FAIR_MODELS.balloon, new Matrix4())) return;
  const { radiusM, detail } = BALLOON_WALL.balloon.standIn;
  const ball = icosphereGeometry(radiusM, detail);
  const { middleM, scale } = BALLOON_WALL.balloon;
  place(ball, { position: { x: 0, y: middleM / scale.y, z: 0 } });
  batches.balloon.flat.add(paint(ball, "#ffffff"));
}

/** The dart (one, its tip to +z): a thin shaft with four red fins. */
function dartMesh(batches: LunaparkBatches, material: Material): Mesh | null {
  const { lengthM, shaftM: shaft, tailM: tail, colors } = BALLOON_WALL.dart;
  const half = lengthM * HALF;
  batches.dart.flat.add(
    beam({ x: 0, y: 0, z: -half }, { x: 0, y: 0, z: half }, shaft, colors.shaft),
  );
  for (const size of [
    { x: tail, y: shaft * HALF, z: tail },
    { x: shaft * HALF, y: tail, z: tail },
  ]) {
    batches.dart.flat.add(turnedBox(size, { x: 0, y: 0, z: -half }, NO_TURN, colors.tail));
  }
  return batches.dart.flat.toMesh(LUNAPARK_NAMES.dart, material, {});
}

function instancesOf(name: string, mesh: Mesh, material: Material, count: number): InstancedMesh {
  const instances = new InstancedMesh(mesh.geometry, material, count);
  instances.name = name;
  instances.receiveShadow = true;
  // They move and their count grows: the sphere is the whole stall.
  instances.boundingSphere = new Sphere(
    new Vector3(BALLOON_STALL.x, GROUND_Y, BALLOON_STALL.z),
    BALLOON_CLICK.heightM,
  );
  return instances;
}

/** The balloons, the bears that are won (none yet) and the dart (seen only in the air). */
export function addBalloonMeshes(batches: LunaparkBatches, mats: MaterialSet, group: Group): void {
  const { bottomY, rowM, columnM, z } = BALLOON_WALL;
  const { scale } = BALLOON_WALL.balloon;
  const balloon = batches.balloon.flat.toMesh(LUNAPARK_NAMES.balloons, mats.lamplit, {});
  shadeBalloon(balloon.geometry);
  const balloons = instancesOf(LUNAPARK_NAMES.balloons, balloon, mats.lamplit, BALLOON_COUNT);
  balloons.instanceMatrix.setUsage(DynamicDrawUsage);
  balloons.userData[DISTRICT_DETAIL_FLAG] = BALLOON_WALL.balloon.seenWithinM;
  const matrix = new Matrix4();
  const color = new Color();
  for (let index = 0; index < BALLOON_COUNT; index += 1) {
    const row = BALLOON_RULES.rows - 1 - Math.floor(index / BALLOON_RULES.columns);
    const column = index % BALLOON_RULES.columns;
    matrix
      .makeScale(scale.x, scale.y, scale.z)
      .setPosition(BALLOON_LEFT_X + column * columnM, bottomY + row * rowM, z);
    balloons.setMatrixAt(index, matrix.premultiply(STALL));
    balloons.setColorAt(index, color.set(balloonColor(index).color));
  }
  group.add(balloons);

  // Lit like the balloons at night: the prize is the moment of the game.
  const bear = batches.prize.flat.toMesh(LUNAPARK_NAMES.prizes, mats.lamplit, {});
  const { places, yawDeg, scale: bearScale } = BALLOON_BEARS.won;
  const bears = instancesOf(LUNAPARK_NAMES.prizes, bear, mats.lamplit, places.length);
  places.forEach((at, index) =>
    bears.setMatrixAt(index, instanceMatrix(at, yawDeg, bearScale).premultiply(STALL)),
  );
  bears.count = 0;
  bears.visible = false;
  group.add(bears);

  const dart = dartMesh(batches, mats.flat);
  if (dart) {
    dart.visible = false;
    dart.frustumCulled = false;
    dart.matrixAutoUpdate = false;
    dart.matrix.copy(STALL);
    group.add(dart);
  }
}
