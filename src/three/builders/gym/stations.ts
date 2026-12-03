import { Matrix4, type BufferGeometry } from "three";

import {
  BARBELL,
  BENCH_PRESS,
  GYM_FINISH,
  GYM_MODEL_BOUNDS,
  GYM_PLATE_MODEL,
  PAD_DETAIL,
  PLATE,
  PULLUP,
  PULLUP_BAR,
  PULLUP_DETAIL,
  SITUP,
  SITUP_DECLINE_RAD,
  situpSurfaceY,
  type GymDetail,
} from "@/config/gym";
import { degToRad } from "@/lib/geometry";

import { instanceMatrix } from "@/three/geometry/instantiate";
import { placementMatrix } from "@/three/geometry/shapes";
import type { ModelSet } from "@/three/models/modelSet";

import { bar as squareBar } from "../playground/parts";
import type { GymBatches, ItemSink } from "./batches";
import { itemSink } from "./batches";
import { paintedBox, revolve } from "./kit";
import { METAL_PART } from "./machines";
import { addPost, bumperPlate, collar, olympicBar, paddedSlab } from "./parts";

const HALF = 1 / 2;
const SIDES = [-1, 1] as const;

/** A rubber cap on the end of a foot beam that runs along `axis`, `at` the end's face, pointing `dir`. */
function addFootCap(
  sink: ItemSink,
  beam: { size: number; height: number },
  at: { x: number; z: number },
  axis: "x" | "z",
  dir: 1 | -1,
): void {
  const cap = PAD_DETAIL.footCap;
  const along = cap.lengthM;
  const across = beam.size + cap.growM * 2;
  sink.paint(
    paintedBox(
      {
        x: axis === "x" ? along : across,
        y: beam.height + cap.growM * 2,
        z: axis === "z" ? along : across,
      },
      {
        x: at.x + (axis === "x" ? dir * along * HALF : 0),
        y: beam.height * HALF,
        z: at.z + (axis === "z" ? dir * along * HALF : 0),
      },
      cap.color,
    ),
  );
}

/**
 * A support under a bench: a cross foot on the ground with rubber caps and, on it, a post up to the
 * pad's underside (a welded box section on its base plate).
 */
function addSupports(
  sink: ItemSink,
  support: { size: number; footWidth: number; footSize: number; zs: readonly number[] },
  underside: (z: number) => number,
  color: string,
  detail: GymDetail,
): void {
  for (const z of support.zs) {
    sink.paint(
      paintedBox(
        { x: support.footWidth, y: support.footSize, z: support.footSize },
        { x: 0, y: support.footSize * HALF, z },
        color,
      ),
    );
    if (detail.small) {
      for (const side of SIDES) {
        addFootCap(
          sink,
          { size: support.footSize, height: support.footSize },
          { x: side * support.footWidth * HALF, z },
          "x",
          side,
        );
      }
    }
    addPost(
      sink,
      {
        x: 0,
        z,
        size: support.size,
        height: underside(z) - support.footSize,
        bottom: support.footSize,
        color,
      },
      detail,
    );
  }
}

/**
 * The pull-up station: two welded posts on base plates with a foot beam and two gussets each, a
 * steel cap over each post, and the bar between them: a dark steel core held by a flange on each
 * post, orange rubber grips where the hands go and steel end caps.
 */
export function addPullup(batches: GymBatches, detail: GymDetail): void {
  const sink = itemSink(batches, PULLUP.item);
  const { halfWidth, postSize, foot, cap, frameColor } = PULLUP;
  const d = PULLUP_DETAIL;
  const postHeight = PULLUP_BAR.y + cap * HALF;
  for (const side of SIDES) {
    const x = side * halfWidth;
    sink.paint(
      paintedBox(
        { x: foot.size, y: foot.size, z: foot.length },
        { x, y: foot.size * HALF, z: PULLUP_BAR.z },
        frameColor,
      ),
    );
    if (detail.small) {
      for (const dir of SIDES) {
        addFootCap(
          sink,
          { size: foot.size, height: foot.size },
          { x, z: PULLUP_BAR.z + dir * foot.length * HALF },
          "z",
          dir,
        );
        // A gusset from the post down to the foot beam, front and back.
        sink.paint(
          squareBar(
            { x, y: foot.size + d.gusset.heightM, z: PULLUP_BAR.z + dir * postSize * HALF },
            { x, y: foot.size, z: PULLUP_BAR.z + dir * (postSize * HALF + d.gusset.lengthM) },
            d.gusset.thicknessM,
            frameColor,
            false,
          ),
        );
      }
    }
    addPost(
      sink,
      {
        x,
        z: PULLUP_BAR.z,
        size: postSize,
        height: postHeight - foot.size,
        bottom: foot.size,
        color: frameColor,
      },
      detail,
    );
    sink.metal(
      paintedBox(
        { x: cap, y: cap * HALF, z: cap },
        { x, y: postHeight + cap * HALF * HALF, z: PULLUP_BAR.z },
        d.capColor,
      ),
    );
    // The flange that holds the bar against the post's inner face.
    const flangeX = x - side * (postSize * HALF + d.flange.thicknessM * HALF);
    sink.paint(
      paintedBox(
        { x: d.flange.thicknessM, y: d.flange.sizeM, z: d.flange.sizeM },
        { x: flangeX, y: PULLUP_BAR.y, z: PULLUP_BAR.z },
        d.coreColor,
      ),
    );
  }
  const barHalf = halfWidth - postSize * HALF - d.flange.thicknessM;
  sink.metal(
    revolve({
      profile: [
        { r: 0, y: -barHalf },
        { r: d.coreRadiusM, y: -barHalf },
        { r: d.coreRadiusM, y: barHalf },
        { r: 0, y: barHalf },
      ],
      sides: detail.roundSides,
      color: d.coreColor,
      axis: "x",
      at: { x: 0, y: PULLUP_BAR.y, z: PULLUP_BAR.z },
    }),
  );
  for (const side of SIDES) {
    sink.paint(
      revolve({
        profile: [
          { r: d.coreRadiusM, y: d.grip.fromM },
          { r: d.grip.radiusM, y: d.grip.fromM, color: GYM_FINISH.rubber },
          { r: d.grip.radiusM, y: d.grip.fromM + d.grip.ringM },
          { r: d.grip.radiusM, y: d.grip.toM - d.grip.ringM, color: GYM_FINISH.rubber },
          { r: d.grip.radiusM, y: d.grip.toM },
          { r: d.coreRadiusM, y: d.grip.toM },
        ],
        sides: detail.roundSides,
        color: d.gripColor,
        axis: "x",
        direction: side,
        at: { x: 0, y: PULLUP_BAR.y, z: PULLUP_BAR.z },
      }),
    );
  }
}

/**
 * The decline sit-up bench: a padded slab sloping up towards the feet on two supports of different
 * height, and a padded roller over the feet held by a post at each side.
 */
export function addSitup(batches: GymBatches, detail: GymDetail): void {
  const sink = itemSink(batches, SITUP.item);
  const { pad, support, roller, frameColor, padColor, rollerColor } = SITUP;
  const sin = Math.sin(SITUP_DECLINE_RAD);
  const cos = Math.cos(SITUP_DECLINE_RAD);
  const middle = (pad.from + pad.to) * HALF;
  // The slab is made round its own middle, laid along the slope, its top through the surface line.
  const slope = placementMatrix({
    rotation: { x: -SITUP_DECLINE_RAD, y: 0, z: 0 },
    position: {
      x: 0,
      y: situpSurfaceY(middle) - cos * pad.thickness * HALF,
      z: middle + sin * pad.thickness * HALF,
    },
  });
  const centre = new Matrix4().makeTranslation(0, -pad.thickness * HALF, 0);
  for (const part of paddedSlab(
    pad.width,
    (pad.to - pad.from) / cos,
    pad.thickness,
    padColor,
    detail,
  )) {
    sink.paint(part.applyMatrix4(centre).applyMatrix4(slope));
  }
  addSupports(sink, support, (z) => situpSurfaceY(z) - pad.thickness / cos, frameColor, detail);

  // The roller: along the slope from the hips, above the surface along its normal.
  const rollerY = situpSurfaceY(0) + sin * roller.along + cos * roller.above;
  const rollerZ = cos * roller.along - sin * roller.above;
  const half = roller.length * HALF;
  const cap = roller.cap;
  sink.paint(
    revolve({
      profile: [
        { r: 0, y: -half },
        { r: roller.radius, y: -half, color: cap.color },
        { r: roller.radius, y: -half + cap.lengthM },
        { r: roller.radius, y: half - cap.lengthM, color: cap.color },
        { r: roller.radius, y: half },
        { r: 0, y: half },
      ],
      sides: detail.roundSides,
      color: rollerColor,
      axis: "x",
      at: { x: 0, y: rollerY, z: rollerZ },
    }),
  );
  for (const side of SIDES) {
    addPost(
      sink,
      {
        x: side * roller.armSpread,
        z: rollerZ,
        size: roller.armSize,
        height: rollerY,
        color: frameColor,
      },
      detail,
    );
  }
}

/** The plate model lies in the x-y plane (its hole along z): a quarter turn puts the hole on the bar (x). */
const PLATE_TURN_DEG = 90;

/**
 * One plate of the barbell from the baked `gym-plate-45` model (stage 16C): its parts (the plate,
 * any steel hub) turned to face along the bar, scaled to the bar's plate size (`PLATE.radiusM`, so
 * it matches the procedural bar) and centred on the bar at `offset` along x. Undefined when the
 * model did not load.
 */
function modelPlate(
  models: ModelSet | undefined,
  offset: number,
): { flat: BufferGeometry[]; metal: BufferGeometry[] } | undefined {
  if (!models?.has(GYM_PLATE_MODEL)) return undefined;
  const { min, max } = GYM_MODEL_BOUNDS[GYM_PLATE_MODEL];
  const size = (PLATE.radiusM * 2) / (max[1] - min[1]);
  const matrix = new Matrix4()
    .makeTranslation(offset, 0, 0)
    .multiply(new Matrix4().makeRotationY(degToRad(PLATE_TURN_DEG)))
    .multiply(new Matrix4().makeScale(size, size, size))
    .multiply(
      new Matrix4().makeTranslation(
        -(min[0] + max[0]) * HALF,
        -(min[1] + max[1]) * HALF,
        -(min[2] + max[2]) * HALF,
      ),
    );
  const flat: BufferGeometry[] = [];
  const metal: BufferGeometry[] = [];
  for (const part of models.partsOf(GYM_PLATE_MODEL)) {
    const geometry = models.geometryOf(GYM_PLATE_MODEL, part).clone().applyMatrix4(matrix);
    (part === METAL_PART ? metal : flat).push(geometry);
  }
  return { flat, metal };
}

/**
 * The barbell: the chrome bar with its knurl, two plates and a collar each side, centred on its own
 * origin (the pivot puts it where the hands are) and turned like the bench press's item, so it
 * lies across the bench. The plates are the baked 45 lb plate model when it loaded (procedural
 * bumper plates otherwise); the plates and the collar rings join the flat mesh, the bar and the
 * clamps the metal mesh.
 */
export function barbellParts(
  detail: GymDetail,
  models?: ModelSet,
  yawDeg: number = BENCH_PRESS.item.yawDeg,
): {
  flat: BufferGeometry[];
  metal: BufferGeometry[];
} {
  const origin = { x: 0, y: 0, z: 0 };
  const flat: BufferGeometry[] = [];
  const metal: BufferGeometry[] = [olympicBar(origin, detail)];
  for (const side of SIDES) {
    BARBELL.plateOffsets.forEach((offset, index) => {
      const plate = modelPlate(models, side * offset);
      if (plate) {
        flat.push(...plate.flat);
        metal.push(...plate.metal);
        return;
      }
      flat.push(
        bumperPlate(
          {
            at: { x: side * offset, y: 0, z: 0 },
            axis: "x",
            direction: side,
            ring: BARBELL.ringColors[index] ?? GYM_FINISH.accentOrange,
          },
          detail,
        ),
      );
    });
    const [ring, clamp] = collar({ x: side * BARBELL.collarOffset, y: 0, z: 0 }, detail);
    if (ring) flat.push(ring);
    if (clamp) metal.push(clamp);
  }
  const turn = instanceMatrix({ x: 0, y: 0, z: 0 }, yawDeg);
  for (const part of [...flat, ...metal]) part.applyMatrix4(turn);
  return { flat, metal };
}
