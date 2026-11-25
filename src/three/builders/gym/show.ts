import { BUILDER_COLORS } from "@/config/builders";
import {
  GYM_BENCHES,
  GYM_FINISH,
  GYM_GATE_SIGN,
  HOOK_DETAIL,
  LIFEGUARD_TOWER,
  OLYMPIC_BAR,
  PARALLEL_BARS,
  RINGS_FRAME,
  SHOWER_POST,
  SQUAT_RACK,
  gymDetail,
  type GymDetail,
} from "@/config/gym";
import { GROUND_Y } from "@/config/world";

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
import { paintedBox, ringProfile, revolve, tube } from "./kit";
import { addHoleRow, addJHook, addPost, addSafetyArm, bumperPlate, olympicBar } from "./parts";

const HALF = 1 / 2;
const QUARTER_TURN = Math.PI / 2;
const SIDES = [-1, 1] as const;

/** A foot beam under a post (a cross foot), a plain box on the floor. */
function foot(
  sink: ItemSink,
  x: number,
  z: number,
  width: number,
  length: number,
  size: number,
  color: string,
): void {
  sink.paint(paintedBox({ x: width, y: size, z: length }, { x, y: size * HALF, z }, color));
}

/** Parallel bars: two round steel rails on welded posts, a cross foot under each end. */
function addParallelBars(sink: ItemSink, detail: GymDetail): void {
  const { length, height, halfSpread, railSize, postSize, footSize, footLength, color, railColor } =
    PARALLEL_BARS;
  const endX = length * HALF - PARALLEL_BARS.postInset;
  for (const side of SIDES) {
    sink.metal(
      tube(
        { x: -length * HALF, y: height, z: side * halfSpread },
        { x: length * HALF, y: height, z: side * halfSpread },
        railSize * HALF,
        detail.thinSides,
        railColor,
        true,
      ),
    );
    for (const end of SIDES) {
      addPost(
        sink,
        {
          x: end * endX,
          z: side * halfSpread,
          size: postSize,
          height: height - footSize,
          bottom: footSize,
          color,
        },
        detail,
      );
    }
  }
  for (const end of SIDES) foot(sink, end * endX, 0, footSize, footLength, footSize, color);
}

/** The rings frame: two welded posts with a foot each, a beam on top, two straps and two rings. */
function addRingsFrame(sink: ItemSink, detail: GymDetail): void {
  const {
    halfWidth,
    height,
    postSize,
    beamSize,
    foot: base,
    rings,
    frameColor,
    ringColor,
    strapColor,
  } = RINGS_FRAME;
  for (const side of SIDES) {
    foot(sink, side * halfWidth, 0, base.size, base.length, base.size, frameColor);
    addPost(
      sink,
      {
        x: side * halfWidth,
        z: 0,
        size: postSize,
        height: height - base.size,
        bottom: base.size,
        color: frameColor,
      },
      detail,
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
    sink.paint(
      revolve({
        profile: ringProfile(rings.radius, rings.barSize, rings.barSize, rings.sides),
        sides: detail.roundSides,
        color: ringColor,
        axis: "z",
        at: { x, y: rings.height, z: 0 },
      }),
    );
  }
}

/**
 * The squat rack: two welded uprights with feet and numbered holes, a top beam, J-hooks and safety
 * arms, and a loaded barbell resting in the hooks, its plates outside the uprights.
 */
function addSquatRack(sink: ItemSink, detail: GymDetail): void {
  const {
    halfWidth,
    height,
    size,
    foot: base,
    hook,
    safety,
    frameColor,
    plateOffsets,
  } = SQUAT_RACK;
  const faceZ = size * HALF;
  const barRadius = OLYMPIC_BAR.shaftRadiusM;
  const barZ = faceZ + HOOK_DETAIL.plateThicknessM + barRadius + HOOK_DETAIL.barClearanceM;
  for (const side of SIDES) {
    const x = side * halfWidth;
    foot(sink, x, 0, base.size, base.length, base.size, frameColor);
    addPost(
      sink,
      { x, z: 0, size, height: height - base.size, bottom: base.size, color: frameColor },
      detail,
    );
    addHoleRow(sink, { x, faceZ, bottom: base.size }, height - base.size, detail);
    addJHook(sink, {
      x,
      faceZ,
      barY: hook.height,
      barZ,
      barRadius,
      width: size * HOOK_DETAIL.widthShare,
    });
    addSafetyArm(sink, { x, y: safety.height, fromZ: faceZ, toZ: faceZ + safety.length }, detail);
  }
  sink.paint(
    paintedBox(
      { x: halfWidth * 2 + size, y: size, z: size },
      { x: 0, y: height - size * HALF, z: 0 },
      frameColor,
    ),
  );
  // The bar rests in the hooks, plates outside them.
  sink.metal(olympicBar({ x: 0, y: hook.height, z: barZ }, detail));
  for (const side of SIDES) {
    plateOffsets.forEach((offset, index) => {
      sink.paint(
        bumperPlate(
          {
            at: { x: side * offset, y: hook.height, z: barZ },
            axis: "x",
            direction: side,
            ring: index === 0 ? GYM_FINISH.accentOrange : GYM_FINISH.accentRed,
          },
          detail,
        ),
      );
    });
  }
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

/**
 * The equipment that is only looked at, and the dressing of the platform and the beach: the
 * parallel bars, the rings frame, the squat rack, the power rack and the cable crossover, the free
 * weights, the conditioning gear and the mirror, the lifeguard tower and the shower. The low tier
 * keeps the `essential` ones, with the thinner detail.
 */
export function addShow(batches: GymBatches, foliageScale: number): void {
  const detail = gymDetail(foliageScale);
  if (isBuilt(PARALLEL_BARS.essential, foliageScale)) {
    addParallelBars(itemSink(batches, PARALLEL_BARS.item), detail);
  }
  if (isBuilt(RINGS_FRAME.essential, foliageScale)) {
    addRingsFrame(itemSink(batches, RINGS_FRAME.item), detail);
  }
  if (isBuilt(SQUAT_RACK.essential, foliageScale)) {
    addSquatRack(itemSink(batches, SQUAT_RACK.item), detail);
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
