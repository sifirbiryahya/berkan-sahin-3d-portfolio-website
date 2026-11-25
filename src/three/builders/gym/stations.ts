import { Matrix4, type BufferGeometry } from "three";

import {
  BARBELL,
  BENCH_PAD_TOP_M,
  BENCH_PRESS,
  GYM_FINISH,
  HOOK_DETAIL,
  OLYMPIC_BAR,
  PAD_DETAIL,
  PULLUP,
  PULLUP_BAR,
  PULLUP_DETAIL,
  SITUP,
  SITUP_DECLINE_RAD,
  benchBarLocal,
  situpSurfaceY,
  type GymDetail,
} from "@/config/gym";

import { instanceMatrix } from "@/three/geometry/instantiate";
import { placementMatrix } from "@/three/geometry/shapes";

import { bar as squareBar } from "../playground/parts";
import type { GymBatches, ItemSink } from "./batches";
import { itemSink } from "./batches";
import { paintedBox, revolve } from "./kit";
import {
  addHoleRow,
  addJHook,
  addPost,
  addSafetyArm,
  bumperPlate,
  collar,
  olympicBar,
  paddedSlab,
} from "./parts";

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

/** The bench press: a padded flat bench on two supports, and the rack the barbell rests in. */
export function addBenchPress(batches: GymBatches, detail: GymDetail): void {
  const sink = itemSink(batches, BENCH_PRESS.item);
  const { pad, support, rack, frameColor, padColor } = BENCH_PRESS;
  const length = pad.to - pad.from;
  const padBottom = BENCH_PAD_TOP_M - pad.thickness;
  const middle = (pad.from + pad.to) * HALF;
  const board = PAD_DETAIL.boardThicknessM;
  const slab = placementMatrix({ position: { x: 0, y: padBottom, z: middle } });
  for (const part of paddedSlab(pad.width, length, pad.thickness, padColor, detail)) {
    sink.paint(part.applyMatrix4(slab));
  }
  sink.paint(
    paintedBox(
      { x: pad.width * PAD_DETAIL.boardWidthShare, y: board, z: length - PAD_DETAIL.bevelM * 2 },
      { x: 0, y: padBottom - board * HALF, z: middle },
      PAD_DETAIL.boardColor,
    ),
  );
  addSupports(sink, support, () => padBottom - board, frameColor, detail);

  // The rack stands behind the bar (towards the head); the hooks reach forward under it.
  const bar = benchBarLocal(0);
  const low = benchBarLocal(1);
  const barRadius = OLYMPIC_BAR.shaftRadiusM;
  const uprightZ = bar.z - rack.behindBarM;
  const faceZ = uprightZ + rack.size * HALF;
  const height = bar.y + rack.overBarM;
  for (const side of SIDES) {
    const x = side * rack.halfWidth;
    sink.paint(
      paintedBox(
        { x: rack.footSize, y: rack.footSize, z: rack.footLength },
        { x, y: rack.footSize * HALF, z: uprightZ },
        frameColor,
      ),
    );
    if (detail.small) {
      for (const dir of SIDES) {
        addFootCap(
          sink,
          { size: rack.footSize, height: rack.footSize },
          { x, z: uprightZ + dir * rack.footLength * HALF },
          "z",
          dir,
        );
      }
    }
    addPost(
      sink,
      {
        x,
        z: uprightZ,
        size: rack.size,
        height: height - rack.footSize,
        bottom: rack.footSize,
        color: frameColor,
      },
      detail,
    );
    addHoleRow(sink, { x, faceZ, bottom: rack.footSize }, height - rack.footSize, detail);
    addJHook(sink, {
      x,
      faceZ,
      barY: bar.y,
      barZ: bar.z,
      barRadius,
      width: rack.size * HOOK_DETAIL.widthShare,
    });
    addSafetyArm(
      sink,
      {
        x,
        y: low.y - barRadius - rack.safetyBelowM,
        fromZ: faceZ,
        toZ: faceZ + rack.safetyLengthM,
      },
      detail,
    );
  }
  sink.paint(
    paintedBox(
      { x: rack.halfWidth * 2, y: rack.size, z: rack.size },
      { x: 0, y: height - rack.size * HALF, z: uprightZ },
      frameColor,
    ),
  );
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

/**
 * The barbell: the chrome bar with its knurl, two bumper plates and a collar each side, centred on
 * its own origin (the pivot puts it where the hands are) and turned like the bench press's item,
 * so it lies across the bench. The plates and the collar rings are black rubber and paint (the
 * flat mesh), the bar and the clamps chrome (the metal mesh).
 */
export function barbellParts(detail: GymDetail): {
  flat: BufferGeometry[];
  metal: BufferGeometry[];
} {
  const origin = { x: 0, y: 0, z: 0 };
  const flat: BufferGeometry[] = [];
  const metal: BufferGeometry[] = [olympicBar(origin, detail)];
  for (const side of SIDES) {
    BARBELL.plateOffsets.forEach((offset, index) => {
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
  const turn = instanceMatrix({ x: 0, y: 0, z: 0 }, BENCH_PRESS.item.yawDeg);
  for (const part of [...flat, ...metal]) part.applyMatrix4(turn);
  return { flat, metal };
}
