import { CABLE_STATION, GYM_FINISH, GYM_LIGHTS, GYM_PLATFORM, type GymDetail } from "@/config/gym";

import type { GymBatches, ItemSink } from "./batches";
import { itemSink } from "./batches";
import { bulb } from "../lunapark/parts";
import { paintedBox, revolve, tube } from "./kit";
import { addPost } from "./parts";

const HALF = 1 / 2;
const SIDES = [-1, 1] as const;

/** One pulley wheel in the x-y plane (its axis along z) with a bracket plate each side. */
function addPulley(
  sink: ItemSink,
  at: { x: number; y: number; z: number },
  detail: GymDetail,
): void {
  const p = CABLE_STATION.pulley;
  sink.metal(
    revolve({
      profile: [
        { r: 0, y: -p.thicknessM * HALF },
        { r: p.radiusM, y: -p.thicknessM * HALF },
        { r: p.radiusM * p.grooveShare, y: 0 },
        { r: p.radiusM, y: p.thicknessM * HALF },
        { r: 0, y: p.thicknessM * HALF },
      ],
      sides: detail.roundSides,
      color: GYM_FINISH.chrome,
      axis: "z",
      at,
    }),
  );
  if (!detail.small) return;
  for (const side of SIDES) {
    sink.paint(
      paintedBox(
        {
          x: p.radiusM * 2 + p.bracketM,
          y: p.radiusM * 2 + p.bracketM,
          z: p.bracketM,
        },
        { x: at.x, y: at.y, z: at.z + side * (p.thicknessM * HALF + p.bracketM * HALF) },
        CABLE_STATION.frameColor,
      ),
    );
  }
}

/** One tower on `side` (-1 left, 1 right): corner posts, a top plate, the weight stack and the cable. */
function addTower(sink: ItemSink, side: -1 | 1, detail: GymDetail): void {
  const c = CABLE_STATION;
  const { tower, stack, pulley } = c;
  const cx = side * c.halfSpan;
  const hx = tower.width * HALF - tower.postSize * HALF;
  const hz = tower.depth * HALF - tower.postSize * HALF;
  for (const sx of SIDES) {
    for (const sz of SIDES) {
      addPost(
        sink,
        {
          x: cx + sx * hx,
          z: sz * hz,
          size: tower.postSize,
          height: tower.height,
          color: c.frameColor,
        },
        detail,
      );
    }
  }
  // Top plate and a crossbar low down that the stack's guide rods start from.
  sink.paint(
    paintedBox(
      { x: tower.width, y: tower.postSize, z: tower.depth },
      { x: cx, y: tower.height - tower.postSize * HALF, z: 0 },
      c.frameColor,
    ),
  );
  sink.paint(
    paintedBox(
      { x: tower.width, y: tower.postSize, z: tower.depth },
      { x: cx, y: stack.fromY - tower.postSize * HALF - stack.baseGapM, z: 0 },
      c.frameColor,
    ),
  );
  // The weight stack: plates on two chrome guide rods, the pinned one in red, a pin in front.
  const stackTop = stack.fromY + stack.pitchM * stack.plates;
  for (let i = 0; i < stack.plates; i += 1) {
    sink.paint(
      paintedBox(
        { x: stack.width, y: stack.thicknessM, z: stack.depth },
        { x: cx, y: stack.fromY + stack.pitchM * i + stack.thicknessM * HALF, z: 0 },
        i === stack.pinned ? stack.pinnedColor : stack.color,
      ),
    );
  }
  for (const sx of SIDES) {
    sink.metal(
      tube(
        { x: cx + sx * stack.rodSpread, y: stack.fromY - stack.baseGapM, z: 0 },
        { x: cx + sx * stack.rodSpread, y: tower.height - tower.postSize, z: 0 },
        stack.rodRadiusM,
        detail.thinSides,
        GYM_FINISH.chrome,
      ),
    );
  }
  const pinY = stack.fromY + stack.pitchM * stack.pinned + stack.thicknessM * HALF;
  sink.metal(
    tube(
      { x: cx, y: pinY, z: stack.depth * HALF },
      { x: cx, y: pinY, z: stack.depth * HALF + c.pin.lengthM },
      c.pin.radiusM,
      detail.thinSides,
      GYM_FINISH.chrome,
      true,
    ),
  );
  sink.paint(
    paintedBox(
      { x: c.pin.knobM, y: c.pin.knobM, z: c.pin.knobM },
      { x: cx, y: pinY, z: stack.depth * HALF + c.pin.lengthM + c.pin.knobM * HALF },
      c.pin.color,
    ),
  );
  // The cable: up from the pinned plate to the top pulley, forward over a second one, down to a handle.
  const topY = pulley.topY;
  addPulley(sink, { x: cx, y: topY, z: 0 }, detail);
  addPulley(sink, { x: cx, y: topY, z: pulley.frontZ }, detail);
  const handleX = cx - side * c.handle.reachX;
  const cable = (
    from: { x: number; y: number; z: number },
    to: { x: number; y: number; z: number },
  ) => sink.metal(tube(from, to, c.cable.radiusM, detail.thinSides, c.cable.color));
  cable({ x: cx, y: stackTop, z: 0 }, { x: cx, y: topY + pulley.radiusM, z: 0 });
  cable(
    { x: cx, y: topY + pulley.radiusM, z: 0 },
    { x: cx, y: topY + pulley.radiusM, z: pulley.frontZ },
  );
  cable(
    { x: cx, y: topY + pulley.radiusM, z: pulley.frontZ },
    { x: handleX, y: c.handle.y + c.handle.gripLengthM * HALF, z: c.handle.frontZ },
  );
  // The handle: a short chrome grip hanging from the cable's end.
  sink.metal(
    tube(
      { x: handleX - c.handle.gripLengthM * HALF, y: c.handle.y, z: c.handle.frontZ },
      { x: handleX + c.handle.gripLengthM * HALF, y: c.handle.y, z: c.handle.frontZ },
      c.handle.gripRadiusM,
      detail.thinSides,
      GYM_FINISH.chrome,
      true,
    ),
  );
}

/** The cable crossover: two towers and a beam between them. */
export function addCableStation(batches: GymBatches, detail: GymDetail): void {
  const sink = itemSink(batches, CABLE_STATION.item, GYM_PLATFORM.lift);
  const c = CABLE_STATION;
  for (const side of SIDES) addTower(sink, side, detail);
  const lights = GYM_LIGHTS.cable;
  const span = c.halfSpan * 2 - c.tower.width;
  for (let i = 0; i < lights.count; i += 1) {
    const point = {
      x: ((i + HALF) / lights.count - HALF) * span,
      y: c.tower.height - c.beam.drop - c.beam.size * HALF - lights.dropM,
      z: 0,
    };
    sink.glass(bulb(point, GYM_LIGHTS.radiusM, GYM_LIGHTS.color));
  }
  sink.paint(
    paintedBox(
      { x: span, y: c.beam.size, z: c.beam.size },
      { x: 0, y: c.tower.height - c.beam.drop, z: 0 },
      c.frameColor,
    ),
  );
}
