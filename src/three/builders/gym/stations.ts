import type { BufferGeometry } from "three";

import {
  BARBELL,
  BENCH_PAD_TOP_M,
  BENCH_PRESS,
  PULLUP,
  PULLUP_BAR,
  SITUP,
  SITUP_DECLINE_RAD,
  benchBarLocal,
  situpSurfaceY,
} from "@/config/gym";

import { instanceMatrix } from "@/three/geometry/instantiate";
import { boxGeometry, cylinderGeometry, place } from "@/three/geometry/shapes";

import { block, styled } from "../parts/style";
import type { GymBatches, ItemSink } from "./batches";
import { itemSink } from "./batches";

const HALF = 1 / 2;
const QUARTER_TURN = Math.PI / 2;
const SIDES = [-1, 1] as const;

/** A painted box standing at `at` (its centre), in the item's frame. */
function paintedBox(
  size: { x: number; y: number; z: number },
  at: { x: number; y: number; z: number },
  color: string,
  omit: Parameters<typeof block>[0]["omit"] = [],
): BufferGeometry {
  return block({ size, at, surface: null, color, omit });
}

/** A support under a bench: a post up to the pad's underside and a cross foot on the ground. */
function addSupports(
  sink: ItemSink,
  support: { size: number; footWidth: number; footSize: number; zs: readonly number[] },
  underside: (z: number) => number,
  color: string,
): void {
  for (const z of support.zs) {
    const height = underside(z);
    sink.paint(
      paintedBox(
        { x: support.size, y: height, z: support.size },
        { x: 0, y: height * HALF, z },
        color,
        ["ny"],
      ),
    );
    sink.paint(
      paintedBox(
        { x: support.footWidth, y: support.footSize, z: support.footSize },
        { x: 0, y: support.footSize * HALF, z },
        color,
      ),
    );
  }
}

/** The pull-up station: two posts with a foot each, the bar and a cap over each post. */
export function addPullup(batches: GymBatches): void {
  const sink = itemSink(batches, PULLUP.item);
  const { halfWidth, postSize, foot, barSize, cap, frameColor, barColor } = PULLUP;
  const postHeight = PULLUP_BAR.y + cap * HALF;
  for (const side of SIDES) {
    const x = side * halfWidth;
    sink.paint(
      paintedBox(
        { x: postSize, y: postHeight, z: postSize },
        { x, y: postHeight * HALF, z: PULLUP_BAR.z },
        frameColor,
        ["ny"],
      ),
    );
    sink.paint(
      paintedBox(
        { x: foot.size, y: foot.size, z: foot.length },
        { x, y: foot.size * HALF, z: PULLUP_BAR.z },
        frameColor,
      ),
    );
    sink.paint(
      paintedBox(
        { x: cap, y: cap * HALF, z: cap },
        { x, y: postHeight + cap * HALF * HALF, z: PULLUP_BAR.z },
        frameColor,
      ),
    );
  }
  sink.paint(
    paintedBox(
      { x: halfWidth * 2, y: barSize, z: barSize },
      { x: 0, y: PULLUP_BAR.y, z: PULLUP_BAR.z },
      barColor,
    ),
  );
}

/** The bench press: a flat padded bench on two supports, and the rack the barbell rests in. */
export function addBenchPress(batches: GymBatches): void {
  const sink = itemSink(batches, BENCH_PRESS.item);
  const { pad, support, rack, frameColor, padColor } = BENCH_PRESS;
  const length = pad.to - pad.from;
  sink.paint(
    paintedBox(
      { x: pad.width, y: pad.thickness, z: length },
      { x: 0, y: BENCH_PAD_TOP_M - pad.thickness * HALF, z: (pad.from + pad.to) * HALF },
      padColor,
    ),
  );
  addSupports(sink, support, () => BENCH_PAD_TOP_M - pad.thickness, frameColor);

  // The rack stands behind the bar (towards the head), the hooks reach forward under it.
  const bar = benchBarLocal(0);
  const uprightZ = bar.z - rack.behindBarM;
  const height = bar.y + rack.overBarM;
  for (const side of SIDES) {
    const x = side * rack.halfWidth;
    sink.paint(
      paintedBox(
        { x: rack.size, y: height, z: rack.size },
        { x, y: height * HALF, z: uprightZ },
        frameColor,
        ["ny"],
      ),
    );
    sink.paint(
      paintedBox(
        { x: rack.footSize, y: rack.footSize, z: rack.footLength },
        { x, y: rack.footSize * HALF, z: uprightZ },
        frameColor,
      ),
    );
    const hookLength = bar.z - uprightZ + rack.hook.length * HALF;
    sink.paint(
      paintedBox(
        { x: rack.hook.size, y: rack.hook.size, z: hookLength },
        {
          x,
          y: bar.y - BARBELL.barSize * HALF - rack.hook.below,
          z: uprightZ + hookLength * HALF,
        },
        frameColor,
      ),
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
 * The decline sit-up bench: a pad sloping up towards the feet on two supports of different height, and
 * a padded roller over the feet held by a post at each side.
 */
export function addSitup(batches: GymBatches): void {
  const sink = itemSink(batches, SITUP.item);
  const { pad, support, roller, frameColor, padColor, rollerColor } = SITUP;
  const sin = Math.sin(SITUP_DECLINE_RAD);
  const cos = Math.cos(SITUP_DECLINE_RAD);
  const middle = (pad.from + pad.to) * HALF;
  // The pad is a box laid along the slope, its top surface through the surface line.
  const slope = place(
    boxGeometry({ x: pad.width, y: pad.thickness, z: (pad.to - pad.from) / cos }),
    {
      rotation: { x: -SITUP_DECLINE_RAD, y: 0, z: 0 },
      position: {
        x: 0,
        y: situpSurfaceY(middle) - cos * pad.thickness * HALF,
        z: middle + sin * pad.thickness * HALF,
      },
    },
  );
  sink.paint(styled(slope, null, padColor));
  addSupports(sink, support, (z) => situpSurfaceY(z) - pad.thickness / cos, frameColor);

  // The roller: along the slope from the hips, above the surface along its normal.
  const rollerY = situpSurfaceY(0) + sin * roller.along + cos * roller.above;
  const rollerZ = cos * roller.along - sin * roller.above;
  const cylinder = cylinderGeometry(roller.radius, roller.radius, roller.length, roller.segments);
  cylinder.translate(0, -roller.length * HALF, 0);
  sink.paint(
    styled(
      place(cylinder, {
        rotation: { x: 0, y: 0, z: QUARTER_TURN },
        position: { x: 0, y: rollerY, z: rollerZ },
      }),
      null,
      rollerColor,
    ),
  );
  for (const side of SIDES) {
    sink.paint(
      paintedBox(
        { x: roller.armSize, y: rollerY, z: roller.armSize },
        { x: side * roller.armSpread, y: rollerY * HALF, z: rollerZ },
        frameColor,
        ["ny"],
      ),
    );
  }
}

/** A plate (a flat disc) on the bar, `x` along the bar from its middle. */
function plate(x: number, color: string): BufferGeometry {
  const { radius, thickness, segments } = BARBELL.plate;
  const disc = cylinderGeometry(radius, radius, thickness, segments);
  disc.translate(0, -thickness * HALF, 0);
  return styled(
    place(disc, { rotation: { x: 0, y: 0, z: QUARTER_TURN }, position: { x, y: 0, z: 0 } }),
    null,
    color,
  );
}

/**
 * The barbell: the bar, two plates and a collar each side, centred on its own origin (the pivot
 * puts it where the hands are) and turned like the bench press's item, so it lies across the bench.
 */
export function barbellParts(): BufferGeometry[] {
  const { length, barSize, plate: plates, collar, barColor, plateColor, plateRimColor } = BARBELL;
  const parts: BufferGeometry[] = [
    block({
      size: { x: length, y: barSize, z: barSize },
      at: { x: 0, y: 0, z: 0 },
      surface: null,
      color: barColor,
    }),
  ];
  for (const side of SIDES) {
    plates.offsets.forEach((offset, index) => {
      parts.push(plate(side * offset, index === 0 ? plateRimColor : plateColor));
    });
    parts.push(
      block({
        size: { x: collar.size, y: collar.size, z: collar.size },
        at: { x: side * collar.offset, y: 0, z: 0 },
        surface: null,
        color: barColor,
      }),
    );
  }
  const turn = instanceMatrix({ x: 0, y: 0, z: 0 }, BENCH_PRESS.item.yawDeg);
  for (const part of parts) part.applyMatrix4(turn);
  return parts;
}
