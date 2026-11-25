import type { BufferGeometry } from "three";

import { BUILDER_COLORS } from "@/config/builders";
import {
  DUMBBELL_RACK,
  GYM_BENCHES,
  GYM_GATE_SIGN,
  LIFEGUARD_TOWER,
  PARALLEL_BARS,
  RINGS_FRAME,
  SHOWER_POST,
  SQUAT_RACK,
} from "@/config/gym";
import { GROUND_Y } from "@/config/world";
import type { Vec3 } from "@/lib/geometry";

import { paint } from "@/three/geometry/attributes";
import { instanceMatrix } from "@/three/geometry/instantiate";
import { cylinderGeometry, place, placementMatrix, quadGeometry } from "@/three/geometry/shapes";
import type { ModelSet } from "@/three/models/modelSet";

import { bulb, signBulbs } from "../lunapark/parts";
import { addBench } from "../parts/districtModels";
import { block, styled } from "../parts/style";
import { isBuilt } from "../park/decor";
import { bar } from "../playground/parts";
import type { GymBatches, ItemSink } from "./batches";
import { itemMatrix, itemSink } from "./batches";

const HALF = 1 / 2;
const QUARTER_TURN = Math.PI / 2;
const SIDES = [-1, 1] as const;

type Size = { x: number; y: number; z: number };

function paintedBox(
  size: Size,
  at: Vec3,
  color: string,
  omit: ("ny" | "py")[] = [],
): BufferGeometry {
  return block({ size, at, surface: null, color, omit });
}

/** A disc standing on its edge across the x axis (a plate), `x` along the bar, centred on `y` and `z`. */
function plate(
  x: number,
  y: number,
  z: number,
  spec: { radius: number; thickness: number; segments: number },
  color: string,
): BufferGeometry {
  const disc = cylinderGeometry(spec.radius, spec.radius, spec.thickness, spec.segments);
  disc.translate(0, -spec.thickness * HALF, 0);
  return styled(
    place(disc, { rotation: { x: 0, y: 0, z: QUARTER_TURN }, position: { x, y, z } }),
    null,
    color,
  );
}

/** Parallel bars: two steel rails on painted posts, a cross foot under each end. */
function addParallelBars(sink: ItemSink): void {
  const { length, height, halfSpread, railSize, postSize, footSize, footLength, color, railColor } =
    PARALLEL_BARS;
  const endX = length * HALF - PARALLEL_BARS.postInset;
  for (const side of SIDES) {
    sink.paint(
      paintedBox(
        { x: length, y: railSize, z: railSize },
        { x: 0, y: height, z: side * halfSpread },
        railColor,
      ),
    );
    for (const end of SIDES) {
      sink.paint(
        paintedBox(
          { x: postSize, y: height, z: postSize },
          { x: end * endX, y: height * HALF, z: side * halfSpread },
          color,
          ["ny"],
        ),
      );
    }
  }
  for (const end of SIDES) {
    sink.paint(
      paintedBox(
        { x: footSize, y: footSize, z: footLength },
        { x: end * endX, y: footSize * HALF, z: 0 },
        color,
      ),
    );
  }
}

/** A ring: a hexagon of small bars in the x-y plane round `centre`. */
function ringParts(centre: Vec3, spec: typeof RINGS_FRAME.rings, color: string): BufferGeometry[] {
  const points = Array.from({ length: spec.sides }, (_, i) => {
    const angle = (i / spec.sides) * Math.PI * 2;
    return {
      x: centre.x + Math.cos(angle) * spec.radius,
      y: centre.y + Math.sin(angle) * spec.radius,
      z: centre.z,
    };
  });
  return points.map((from, i) =>
    bar(from, points[(i + 1) % points.length] ?? from, spec.barSize, color, false),
  );
}

/** The rings frame: two posts with a foot each, a beam on top, two straps and the rings. */
function addRingsFrame(sink: ItemSink): void {
  const { halfWidth, height, postSize, beamSize, foot, rings, frameColor, ringColor, strapColor } =
    RINGS_FRAME;
  for (const side of SIDES) {
    sink.paint(
      paintedBox(
        { x: postSize, y: height, z: postSize },
        { x: side * halfWidth, y: height * HALF, z: 0 },
        frameColor,
        ["ny"],
      ),
    );
    sink.paint(
      paintedBox(
        { x: foot.size, y: foot.size, z: foot.length },
        { x: side * halfWidth, y: foot.size * HALF, z: 0 },
        frameColor,
      ),
    );
  }
  sink.paint(
    paintedBox(
      { x: halfWidth * 2 + postSize, y: beamSize, z: beamSize },
      { x: 0, y: height - beamSize * HALF, z: 0 },
      frameColor,
    ),
  );
  for (const side of SIDES) {
    const x = side * rings.spread;
    const strapTop = height - beamSize;
    const strapBottom = rings.height + rings.radius;
    sink.paint(
      paintedBox(
        { x: rings.strapSize, y: strapTop - strapBottom, z: rings.strapSize },
        { x, y: (strapTop + strapBottom) * HALF, z: 0 },
        strapColor,
      ),
    );
    for (const part of ringParts({ x, y: rings.height, z: 0 }, rings, ringColor)) sink.paint(part);
  }
}

/** The squat rack: two uprights with feet, a top beam, hooks, safety arms and a loaded barbell. */
function addSquatRack(sink: ItemSink): void {
  const { halfWidth, height, size, foot, hook, safety, frameColor, barColor, barSize, barLength } =
    SQUAT_RACK;
  for (const side of SIDES) {
    const x = side * halfWidth;
    sink.paint(
      paintedBox({ x: size, y: height, z: size }, { x, y: height * HALF, z: 0 }, frameColor, [
        "ny",
      ]),
    );
    sink.paint(
      paintedBox(
        { x: foot.size, y: foot.size, z: foot.length },
        { x, y: foot.size * HALF, z: 0 },
        frameColor,
      ),
    );
    sink.paint(
      paintedBox(
        { x: hook.size, y: hook.size, z: hook.length },
        { x, y: hook.height, z: (hook.length + size) * HALF },
        frameColor,
      ),
    );
    sink.paint(
      paintedBox(
        { x: safety.size, y: safety.size, z: safety.length },
        { x, y: safety.height, z: (safety.length + size) * HALF },
        frameColor,
      ),
    );
  }
  sink.paint(
    paintedBox(
      { x: halfWidth * 2 + size, y: size, z: size },
      { x: 0, y: height - size * HALF, z: 0 },
      frameColor,
    ),
  );
  // The bar rests in the hooks, plates outside them.
  const barY = hook.height + (hook.size + barSize) * HALF;
  const barZ = (hook.length + size) * HALF;
  sink.paint(
    paintedBox({ x: barLength, y: barSize, z: barSize }, { x: 0, y: barY, z: barZ }, barColor),
  );
  for (const side of SIDES) {
    sink.paint(
      plate(side * SQUAT_RACK.plate.offset, barY, barZ, SQUAT_RACK.plate, SQUAT_RACK.plateColor),
    );
  }
}

/** The dumbbell rack: a frame with two shelves and a row of dumbbells on each. */
function addDumbbellRack(sink: ItemSink): void {
  const { width, depth, shelves, shelfThickness, postSize, dumbbell, frameColor, colors } =
    DUMBBELL_RACK;
  const top = Math.max(...shelves) + dumbbell.head.size + DUMBBELL_RACK.overDumbbellsM;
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
  const { handle, head } = dumbbell;
  const { lip, foot } = DUMBBELL_RACK.detail;
  // Feet under the posts' ends keep the rack off the sand, a crossbar braces the back.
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
  shelves.forEach((shelfY, shelf) => {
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
    for (let i = 0; i < dumbbell.count; i += 1) {
      const x = ((i + HALF) / dumbbell.count - HALF) * (width - postSize * 2);
      const y = shelfY + (shelfThickness + head.size) * HALF;
      const color = colors[(i + shelf) % colors.length] ?? frameColor;
      sink.paint(
        paintedBox({ x: handle.size, y: handle.size, z: handle.length }, { x, y, z: 0 }, color),
      );
      for (const end of SIDES) {
        sink.paint(
          paintedBox(
            { x: head.size, y: head.size, z: head.length },
            { x, y, z: end * (handle.length + head.length) * HALF },
            color,
          ),
        );
        // A steel cap on each head's outer end.
        sink.paint(
          paintedBox(
            {
              x: head.size * DUMBBELL_RACK.detail.cap.share,
              y: head.size * DUMBBELL_RACK.detail.cap.share,
              z: DUMBBELL_RACK.detail.cap.lengthM,
            },
            {
              x,
              y,
              z:
                end *
                ((handle.length + head.length) * HALF +
                  (head.length + DUMBBELL_RACK.detail.cap.lengthM) * HALF),
            },
            DUMBBELL_RACK.detail.cap.color,
          ),
        );
      }
    }
  });
}

/** The lifeguard tower: a cabin on stilts looking out to sea, a ladder at the back and a flag. */
function addLifeguardTower(batches: GymBatches): void {
  const tower = LIFEGUARD_TOWER;
  const sink = itemSink(batches, { at: tower.at, yawDeg: tower.yawDeg });
  const half = tower.legSpread * HALF;
  const deckTop = tower.deckHeight + tower.deckThickness * HALF;
  for (const sx of SIDES) {
    for (const sz of SIDES) {
      sink.paint(
        paintedBox(
          { x: tower.legSize, y: tower.deckHeight, z: tower.legSize },
          { x: sx * half, y: tower.deckHeight * HALF, z: sz * half },
          tower.legColor,
          ["ny"],
        ),
      );
    }
    // A diagonal brace on each side.
    sink.paint(
      bar(
        { x: sx * half, y: tower.braceInsetM, z: -half },
        { x: sx * half, y: tower.deckHeight - tower.braceInsetM, z: half },
        tower.legSize * HALF,
        tower.legColor,
        false,
      ),
    );
  }
  sink.wood(
    block({
      size: { x: tower.deckSize, y: tower.deckThickness, z: tower.deckSize },
      at: { x: 0, y: tower.deckHeight, z: 0 },
      surface: "timber",
      color: tower.deckColor,
    }),
  );
  const { cabin } = tower;
  const { band } = cabin;
  const cabinY = deckTop + cabin.height * HALF;
  // The cabin's walls are open towards the sea (+z): a back and two sides, and a red band round.
  sink.paint(
    paintedBox(
      { x: cabin.width, y: cabin.height, z: cabin.depth * cabin.wallShare },
      { x: 0, y: cabinY, z: -cabin.depth * HALF },
      tower.bodyColor,
    ),
  );
  for (const side of SIDES) {
    sink.paint(
      paintedBox(
        { x: cabin.depth * cabin.wallShare, y: cabin.height, z: cabin.depth },
        { x: side * cabin.width * HALF, y: cabinY, z: 0 },
        tower.bodyColor,
      ),
    );
  }
  sink.paint(
    paintedBox(
      {
        x: cabin.width + cabin.roofOverhang,
        y: cabin.roofThickness,
        z: cabin.depth + cabin.roofOverhang,
      },
      { x: 0, y: deckTop + cabin.height + cabin.roofThickness * HALF, z: 0 },
      tower.accentColor,
    ),
  );
  sink.paint(
    paintedBox(
      { x: cabin.width, y: cabin.height * band.heightShare, z: cabin.depth * band.depthShare },
      {
        x: 0,
        y: deckTop + cabin.height * band.riseShare,
        z: -cabin.depth * HALF + cabin.depth * band.insetShare,
      },
      tower.accentColor,
    ),
  );
  // Windows: a frame and a lit pane in each side wall and in the back wall.
  const win = cabin.window;
  const winY = deckTop + cabin.height * win.riseShare;
  const spots = [
    { x: -cabin.width * HALF, z: 0, turn: -QUARTER_TURN },
    { x: cabin.width * HALF, z: 0, turn: QUARTER_TURN },
    { x: 0, z: -cabin.depth * HALF, turn: Math.PI },
  ];
  const matrix = itemMatrix({ at: tower.at, yawDeg: tower.yawDeg });
  for (const spot of spots) {
    const frame = placementMatrix({
      position: { x: spot.x, y: winY, z: spot.z },
      rotation: { x: 0, y: spot.turn, z: 0 },
    }).premultiply(matrix);
    // In the wall's own frame +z points out of the wall: the frame is four bars, the pane a quad.
    for (const [w, h, x, y] of [
      [win.width + win.frameM * 2, win.frameM, 0, (win.height + win.frameM) * HALF],
      [win.width + win.frameM * 2, win.frameM, 0, -(win.height + win.frameM) * HALF],
      [win.frameM, win.height, (win.width + win.frameM) * HALF, 0],
      [win.frameM, win.height, -(win.width + win.frameM) * HALF, 0],
    ] as const) {
      batches.flat.add(
        block({
          size: { x: w, y: h, z: win.frameM },
          at: { x, y, z: cabin.depth * cabin.wallShare * HALF + win.frameM * HALF },
          surface: null,
          color: tower.legColor,
        }),
        frame,
      );
    }
    batches.glass.add(
      paint(
        place(quadGeometry(win.width, win.height), {
          position: { x: 0, y: 0, z: cabin.depth * cabin.wallShare * HALF + win.frameM * HALF },
        }),
        BUILDER_COLORS.glow,
      ),
      frame,
    );
  }
  // The ladder leans against the back (-z) of the deck.
  const { ladder } = tower;
  const run = tower.deckHeight + ladder.reachM;
  const foot = -half - ladder.footM;
  const top = -half - ladder.reachM;
  for (const side of SIDES) {
    sink.wood(
      bar(
        { x: side * ladder.width * HALF, y: 0, z: foot },
        { x: side * ladder.width * HALF, y: run, z: top },
        ladder.railSize,
        ladder.color,
        true,
      ),
    );
  }
  for (let i = 1; i <= ladder.rungs; i += 1) {
    const t = i / (ladder.rungs + 1);
    sink.wood(
      bar(
        { x: -ladder.width * HALF, y: run * t, z: foot + (top - foot) * t },
        { x: ladder.width * HALF, y: run * t, z: foot + (top - foot) * t },
        ladder.rungSize,
        ladder.color,
        true,
      ),
    );
  }
}

/** A beach shower: a post with a rose on an arm, a tap and a round drain. */
function addShower(batches: GymBatches): void {
  const shower = SHOWER_POST;
  const sink = itemSink(batches, { at: shower.at, yawDeg: 0 });
  sink.paint(
    paintedBox(
      { x: shower.postSize, y: shower.height, z: shower.postSize },
      { x: 0, y: shower.height * HALF, z: 0 },
      shower.color,
      ["ny"],
    ),
  );
  sink.paint(
    paintedBox(
      { x: shower.postSize * HALF, y: shower.postSize * HALF, z: shower.head.reach },
      { x: 0, y: shower.height, z: shower.head.reach * HALF },
      shower.color,
    ),
  );
  const { head, tap, base } = shower;
  const rose = cylinderGeometry(head.radius, head.radius, head.height, head.segments);
  sink.paint(
    styled(
      place(rose, { position: { x: 0, y: shower.height - head.height, z: head.reach } }),
      null,
      shower.color,
    ),
  );
  sink.paint(
    paintedBox(
      { x: tap.size, y: tap.size, z: tap.reach },
      { x: 0, y: tap.height, z: tap.reach * HALF },
      shower.color,
    ),
  );
  const drain = cylinderGeometry(base.radius, base.radius, base.height, base.segments);
  sink.paint(styled(drain, null, base.color));
}

/** The show equipment and the dressing of the platform and the beach; the low tier keeps the essential ones. */
export function addShow(batches: GymBatches, foliageScale: number): void {
  if (isBuilt(PARALLEL_BARS.essential, foliageScale)) {
    addParallelBars(itemSink(batches, PARALLEL_BARS.item));
  }
  if (isBuilt(RINGS_FRAME.essential, foliageScale)) {
    addRingsFrame(itemSink(batches, RINGS_FRAME.item));
  }
  if (isBuilt(SQUAT_RACK.essential, foliageScale)) {
    addSquatRack(itemSink(batches, SQUAT_RACK.item));
  }
  if (isBuilt(DUMBBELL_RACK.essential, foliageScale)) {
    addDumbbellRack(itemSink(batches, DUMBBELL_RACK.item));
  }
  if (isBuilt(LIFEGUARD_TOWER.essential, foliageScale)) addLifeguardTower(batches);
  if (isBuilt(SHOWER_POST.essential, foliageScale)) addShower(batches);
}

/**
 * The sign over the gate: two poles up from the gate posts, a dark board between them and "GYM" in
 * bulbs on its south face, with a frame of warm white bulbs round it (the bulbs are on the glass batch, so
 * they shine at night).
 */
export function addGateSign(batches: GymBatches): void {
  const { x, z, boardZ, poleSizeM, poleOffsetX, poleHeightM, poleColor, board, boardColor, frame } =
    GYM_GATE_SIGN;
  for (const side of SIDES) {
    batches.flat.add(
      block({
        size: { x: poleSizeM, y: poleHeightM, z: poleSizeM },
        at: { x: x + side * poleOffsetX, y: GROUND_Y + poleHeightM * HALF, z },
        surface: null,
        color: poleColor,
        omit: ["ny"],
      }),
    );
  }
  const boardY = board.bottomY + board.height * HALF;
  batches.flat.add(
    block({
      size: { x: board.width, y: board.height, z: board.thickness },
      at: { x, y: boardY, z: boardZ },
      surface: null,
      color: boardColor,
    }),
  );
  const faceZ = boardZ + board.thickness * HALF + GYM_GATE_SIGN.bulbLiftM;
  for (const part of signBulbs(GYM_GATE_SIGN.sign, { x, y: boardY, z: faceZ })) {
    batches.glass.add(part);
  }
  const halfWidth = board.width * HALF - frame.insetM;
  const halfHeight = board.height * HALF - frame.insetM;
  const across = Math.max(1, Math.round((halfWidth * 2) / frame.spacingM));
  const up = Math.max(1, Math.round((halfHeight * 2) / frame.spacingM));
  const frameBulb = (bx: number, by: number) =>
    batches.glass.add(bulb({ x: bx, y: by, z: faceZ }, frame.radiusM, frame.color));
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

/** The benches on the sand: the square's bench, turned to look out to sea (they are sat on, so always built). */
export function addBenches(batches: GymBatches, models?: ModelSet): void {
  for (const bench of GYM_BENCHES) {
    addBench(batches, models, instanceMatrix({ x: bench.x, y: 0, z: bench.z }, bench.yawDeg));
  }
}
