import { MathUtils, type BufferGeometry } from "three";

import {
  CHALK_BUCKET,
  DUMBBELL_RACK,
  GYM_FINISH,
  KETTLEBELLS,
  MEDICINE_BALLS,
  PLATE,
  PLATE_TREE,
  type GymDetail,
} from "@/config/gym";

import type { ItemSink } from "./batches";
import { EPSILON, ballProfile, paintedBox, revolve, ringProfile, tube } from "./kit";
import { bumperPlate } from "./parts";

const HALF = 1 / 2;
/** A hex head has six sides. */
const HEX_SIDES = 6;
const SIDES = [-1, 1] as const;
/** The across-the-flats width of a hexagon to the radius of the circle through its corners. */
const HEX_CIRCUMRADIUS_PER_FLAT = 1 / (2 * Math.cos(Math.PI / HEX_SIDES));

/**
 * One hex rubber dumbbell lying along z at (`x`, `y`): a chrome handle with a band of dark knurl
 * and a hexagonal head at each end (a flat on the bottom), a steel face on each head. `mark` paints
 * a band of colour on the heads (the weight marker).
 */
function dumbbellParts(
  at: { x: number; y: number },
  head: { size: number; length: number },
  mark: string | undefined,
  detail: GymDetail,
): { rubber: BufferGeometry[]; metal: BufferGeometry[] } {
  const d = DUMBBELL_RACK.dumbbell;
  const half = d.handle.length * HALF;
  const knurlHalf = half * d.handle.knurlShare;
  const radius = head.size * HEX_CIRCUMRADIUS_PER_FLAT;
  const rubber: BufferGeometry[] = [];
  const metal: BufferGeometry[] = [
    revolve({
      profile: [
        { r: d.handle.radius, y: -half },
        { r: d.handle.radius, y: -knurlHalf, color: d.handle.knurlColor },
        { r: d.handle.radius, y: knurlHalf, color: GYM_FINISH.chrome },
        { r: d.handle.radius, y: half },
      ],
      sides: detail.thinSides,
      color: GYM_FINISH.chrome,
      axis: "z",
      at: { x: at.x, y: at.y, z: 0 },
    }),
  ];
  for (const side of SIDES) {
    rubber.push(
      revolve({
        profile: [
          { r: 0, y: 0 },
          { r: radius, y: 0 },
          { r: radius, y: head.length, color: mark },
          { r: radius * d.cap.share, y: head.length, color: GYM_FINISH.rubber },
          { r: 0, y: head.length, color: GYM_FINISH.steel },
        ],
        sides: HEX_SIDES,
        color: GYM_FINISH.rubber,
        facets: true,
        axis: "z",
        direction: side,
        at: { x: at.x, y: at.y, z: side * half },
      }),
    );
  }
  return { rubber, metal };
}

/**
 * The dumbbell rack: a frame with two shelves, ten hex dumbbells on each (five pairs of the same
 * weight twice), graded in size from the lightest to the heaviest.
 */
export function addDumbbellRack(sink: ItemSink, detail: GymDetail): void {
  const { width, depth, shelves, shelfThickness, postSize, dumbbell, frameColor } = DUMBBELL_RACK;
  const { lip, foot } = DUMBBELL_RACK.detail;
  const top = Math.max(...shelves) + dumbbell.head.sizeTo + DUMBBELL_RACK.overDumbbellsM;
  for (const sx of SIDES) {
    for (const sz of SIDES) {
      sink.paint(
        paintedBox(
          { x: postSize, y: top, z: postSize },
          {
            x: sx * (width * HALF - postSize * HALF),
            y: top * HALF,
            z: sz * (depth * HALF - postSize * HALF),
          },
          frameColor,
          ["ny"],
        ),
      );
    }
  }
  // Feet under the posts' ends keep the rack off the floor, a crossbar braces the back.
  for (const sz of SIDES) {
    sink.paint(
      paintedBox(
        { x: width + foot.overhangM * 2, y: foot.heightM, z: foot.depthM },
        { x: 0, y: foot.heightM * HALF, z: sz * (depth * HALF - foot.depthM * HALF) },
        frameColor,
      ),
    );
  }
  sink.paint(
    paintedBox(
      { x: width, y: lip.heightM, z: postSize },
      { x: 0, y: top - lip.heightM * HALF, z: -(depth * HALF - postSize * HALF) },
      frameColor,
    ),
  );
  const { head } = dumbbell;
  const count = dumbbell.perShelf;
  const sizeAt = (i: number) => MathUtils.lerp(head.sizeFrom, head.sizeTo, i / (count - 1));
  const lengthAt = (i: number) => MathUtils.lerp(head.lengthFrom, head.lengthTo, i / (count - 1));
  const occupied =
    Array.from({ length: count }, (_, i) => sizeAt(i)).reduce((a, b) => a + b, 0) +
    dumbbell.gapM * (count - 1);
  shelves.forEach((shelfY) => {
    sink.paint(
      paintedBox({ x: width, y: shelfThickness, z: depth }, { x: 0, y: shelfY, z: 0 }, frameColor),
    );
    // A raised lip along the front edge so the dumbbells stay on the shelf.
    sink.paint(
      paintedBox(
        { x: width, y: lip.heightM, z: lip.thicknessM },
        {
          x: 0,
          y: shelfY + (shelfThickness + lip.heightM) * HALF,
          z: depth * HALF - lip.thicknessM * HALF,
        },
        DUMBBELL_RACK.detail.lipColor,
      ),
    );
    let x = -occupied * HALF;
    for (let i = 0; i < count; i += 1) {
      const size = sizeAt(i);
      x += size * HALF;
      const markIndex = Math.floor((i + 1) / dumbbell.markEvery) - 1;
      const mark =
        (i + 1) % dumbbell.markEvery === 0
          ? dumbbell.markColors[markIndex % dumbbell.markColors.length]
          : undefined;
      const parts = dumbbellParts(
        { x, y: shelfY + (shelfThickness + size) * HALF },
        { size, length: lengthAt(i) },
        mark,
        detail,
      );
      for (const part of parts.rubber) sink.paint(part);
      for (const part of parts.metal) sink.metal(part);
      x += size * HALF + dumbbell.gapM;
    }
  });
}

/**
 * The plate tree: a chrome post on a cross foot with arms that carry plates, the plates facing
 * the camera. Arms alternate in reach so neighbouring plates do not meet.
 */
export function addPlateTree(sink: ItemSink, detail: GymDetail): void {
  const t = PLATE_TREE;
  const thickness = PLATE.thicknessM;
  sink.metal(
    tube(
      { x: 0, y: 0, z: 0 },
      { x: 0, y: t.postHeightM, z: 0 },
      t.postRadiusM,
      detail.thinSides,
      GYM_FINISH.chrome,
      true,
    ),
  );
  sink.paint(
    paintedBox(
      { x: t.foot.length, y: t.foot.size, z: t.foot.size },
      { x: 0, y: t.foot.size * HALF, z: 0 },
      GYM_FINISH.paint,
    ),
  );
  sink.paint(
    paintedBox(
      { x: t.foot.size, y: t.foot.size, z: t.foot.length },
      { x: 0, y: t.foot.size * HALF, z: 0 },
      GYM_FINISH.paint,
    ),
  );
  t.levels.forEach((level, index) => {
    const rings = [GYM_FINISH.accentOrange, GYM_FINISH.accentRed];
    for (const side of SIDES) {
      const reach = level.plateZ + thickness * HALF + t.armPastPlateM;
      const doubled = index === t.secondPlateLevel;
      sink.metal(
        tube(
          { x: 0, y: level.y, z: 0 },
          { x: 0, y: level.y, z: side * (reach + (doubled ? thickness : 0)) },
          t.armRadiusM,
          detail.thinSides,
          GYM_FINISH.chrome,
          true,
        ),
      );
      const plateCount = doubled ? 2 : 1;
      for (let k = 0; k < plateCount; k += 1) {
        sink.paint(
          bumperPlate(
            {
              at: { x: 0, y: level.y, z: side * (level.plateZ + k * thickness) },
              axis: "z",
              direction: side,
              ring: rings[(index + k) % rings.length] ?? GYM_FINISH.accentRed,
            },
            detail,
          ),
        );
      }
    }
  });
}

/** One kettlebell standing on the floor at (`x`, `z`): a ball with a flat base and a round handle. */
function kettlebellParts(
  at: { x: number; z: number },
  radius: number,
  color: string,
  detail: GymDetail,
): BufferGeometry[] {
  const k = KETTLEBELLS;
  const centreY = radius * k.baseShare;
  const start = Math.asin(-k.baseShare);
  const arc = Array.from({ length: detail.ballRings + 1 }, (_, i) => {
    const angle = start + (i / detail.ballRings) * (Math.PI / 2 - start);
    return {
      r: Math.abs(Math.cos(angle)) < EPSILON ? 0 : radius * Math.cos(angle),
      y: centreY + radius * Math.sin(angle),
    };
  });
  const first = arc[0];
  const body = revolve({
    profile: [{ r: 0, y: 0 }, { r: first?.r ?? radius, y: 0 }, ...arc],
    sides: detail.ballSides,
    color,
    at: { x: at.x, y: 0, z: at.z },
  });
  const ringRadius = radius * k.handle.radiusShare;
  const handle = revolve({
    profile: ringProfile(
      ringRadius,
      k.handle.tubeRadiusM,
      k.handle.tubeRadiusM,
      k.handle.profilePoints,
    ),
    sides: detail.thinSides,
    color,
    axis: "z",
    at: {
      x: at.x,
      y: centreY + radius + ringRadius * k.handle.riseShare,
      z: at.z,
    },
  });
  return [body, handle];
}

/** The row of kettlebells, graded in size, side by side along x. */
export function addKettlebells(sink: ItemSink, detail: GymDetail): void {
  const k = KETTLEBELLS;
  const total = k.radii.reduce((sum, r) => sum + r * 2, 0) + k.gapM * (k.radii.length - 1);
  let x = -total * HALF;
  k.radii.forEach((radius, index) => {
    x += radius;
    const color = k.colors[index % k.colors.length] ?? GYM_FINISH.rubber;
    for (const part of kettlebellParts({ x, z: 0 }, radius, color, detail)) sink.paint(part);
    x += radius + k.gapM;
  });
}

/** Medicine balls on the floor, each with a seam round its equator. */
export function addMedicineBalls(sink: ItemSink, detail: GymDetail): void {
  const m = MEDICINE_BALLS;
  const rings = detail.ballRings;
  const equatorBands = [rings / 2 - 1, rings / 2];
  for (const ball of m.balls) {
    sink.paint(
      revolve({
        profile: ballProfile(m.radiusM, rings, (band) =>
          equatorBands.includes(band) ? m.seamColor : undefined,
        ),
        sides: detail.ballSides,
        color: ball.color,
        at: { x: ball.x, y: m.radiusM, z: ball.z },
      }),
    );
  }
}

/** The chalk bucket: a tapered pail with a band round it, filled with chalk to just under its rim. */
export function addChalkBucket(sink: ItemSink, detail: GymDetail): void {
  const c = CHALK_BUCKET;
  const rim = c.rimM;
  const wallAt = (share: number) => ({
    r: c.bottomRadiusM + (c.topRadiusM - c.bottomRadiusM) * share,
    y: c.heightM * share,
  });
  const bandFrom = wallAt(c.band.fromShare);
  const bandTo = wallAt(c.band.toShare);
  sink.paint(
    revolve({
      profile: [
        { r: 0, y: 0 },
        { r: c.bottomRadiusM, y: 0 },
        { r: bandFrom.r, y: bandFrom.y, color: c.bandColor },
        { r: bandTo.r, y: bandTo.y },
        { r: c.topRadiusM, y: c.heightM },
        { r: c.topRadiusM - rim, y: c.heightM },
        { r: c.topRadiusM - rim, y: c.heightM - c.chalkDropM, color: GYM_FINISH.chalk },
        { r: 0, y: c.heightM - c.chalkDropM },
      ],
      sides: detail.roundSides,
      color: c.color,
    }),
  );
}
