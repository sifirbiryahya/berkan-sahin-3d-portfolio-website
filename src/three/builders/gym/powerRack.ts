import {
  GYM_FINISH,
  GYM_LIGHTS,
  GYM_PLATFORM,
  HOOK_DETAIL,
  LIFTING_PLATFORM,
  OLYMPIC_BAR,
  PLATE,
  POWER_RACK,
  type GymDetail,
} from "@/config/gym";

import type { GymBatches, ItemSink } from "./batches";
import { itemSink } from "./batches";
import { bulb } from "../lunapark/parts";
import { paintedBox, timberBox, tube } from "./kit";
import { addHoleRow, addJHook, addPost, bumperPlate, olympicBar } from "./parts";

const HALF = 1 / 2;
const SIDES = [-1, 1] as const;

/**
 * A lifting platform: boards of wood in the middle (seams between them) and a strip of black rubber
 * at each side, centred on x = 0 at `centerZ` of the item. Its top is `LIFTING_PLATFORM.thicknessM`
 * over the floor.
 */
function addLiftingPlatform(sink: ItemSink, centerZ: number): void {
  const p = LIFTING_PLATFORM;
  const middleWidth = p.widthM - p.stripM * 2;
  const board = middleWidth / p.boards;
  for (let i = 0; i < p.boards; i += 1) {
    sink.wood(
      timberBox(
        { x: board - p.seamM, y: p.thicknessM, z: p.depthM },
        { x: -middleWidth * HALF + board * (i + HALF), y: p.thicknessM * HALF, z: centerZ },
        p.woodColor,
      ),
    );
  }
  for (const side of SIDES) {
    sink.paint(
      paintedBox(
        { x: p.stripM, y: p.thicknessM, z: p.depthM },
        { x: side * (middleWidth + p.stripM) * HALF, y: p.thicknessM * HALF, z: centerZ },
        p.stripColor,
      ),
    );
  }
}

/**
 * The power rack on its lifting platform: four welded uprights with numbered holes and a brick red
 * band at the top, a top frame, a chrome pull-up bar across the front, J-hooks holding a loaded
 * barbell, orange spotter arms and horn pegs with plates on the rear uprights. Everything stands on
 * the platform.
 */
export function addPowerRack(batches: GymBatches, detail: GymDetail): void {
  const sink = itemSink(batches, POWER_RACK.item, GYM_PLATFORM.lift);
  const r = POWER_RACK;
  const floor = LIFTING_PLATFORM.thicknessM;
  addLiftingPlatform(sink, r.platform.centerZ);

  for (const sx of SIDES) {
    for (const sz of SIDES) {
      const x = sx * r.halfWidth;
      const z = sz * r.halfDepth;
      addPost(
        sink,
        { x, z, size: r.postSize, height: r.height - floor, bottom: floor, color: r.frameColor },
        detail,
      );
      const band = r.capBand;
      sink.paint(
        paintedBox(
          { x: r.postSize + band.growM * 2, y: band.heightM, z: r.postSize + band.growM * 2 },
          { x, y: r.height - band.heightM * HALF - band.growM, z },
          band.color,
          ["ny", "py"],
        ),
      );
      addHoleRow(
        sink,
        { x, faceZ: z + r.postSize * HALF, bottom: floor },
        r.height - floor,
        detail,
      );
    }
  }
  // The top frame: front and rear rails across, a rail along each side; a foot rail along each side.
  const railY = r.height - r.railSize * HALF;
  for (const sz of SIDES) {
    sink.paint(
      paintedBox(
        { x: r.halfWidth * 2, y: r.railSize, z: r.railSize },
        { x: 0, y: railY, z: sz * r.halfDepth },
        r.frameColor,
      ),
    );
  }
  for (const sx of SIDES) {
    sink.paint(
      paintedBox(
        { x: r.railSize, y: r.railSize, z: r.halfDepth * 2 },
        { x: sx * r.halfWidth, y: railY, z: 0 },
        r.frameColor,
      ),
    );
    sink.paint(
      paintedBox(
        { x: r.railSize, y: r.railSize, z: r.halfDepth * 2 },
        { x: sx * r.halfWidth, y: floor + r.railSize * HALF, z: 0 },
        r.frameColor,
      ),
    );
  }
  // Work lights under the top front rail.
  const lights = GYM_LIGHTS.rack;
  for (let i = 0; i < lights.count; i += 1) {
    const x = ((i + HALF) / lights.count - HALF) * r.halfWidth * 2;
    const point = { x, y: r.height - r.railSize - lights.dropM, z: r.halfDepth + lights.frontM };
    sink.glass(bulb(point, GYM_LIGHTS.radiusM, GYM_LIGHTS.color));
  }
  // The chrome pull-up bar across the front.
  sink.metal(
    tube(
      { x: -r.halfWidth, y: r.pullupY, z: r.halfDepth },
      { x: r.halfWidth, y: r.pullupY, z: r.halfDepth },
      r.pullupRadiusM,
      detail.thinSides,
      GYM_FINISH.chrome,
      true,
    ),
  );
  // Spotter arms: orange tubes between the front and rear uprights, inside them.
  const inner = r.halfWidth - r.postSize * HALF - HOOK_DETAIL.safetyRadiusM;
  for (const sx of SIDES) {
    sink.paint(
      tube(
        { x: sx * inner, y: r.spotterY, z: -r.halfDepth },
        { x: sx * inner, y: r.spotterY, z: r.halfDepth + r.postSize },
        HOOK_DETAIL.safetyRadiusM,
        detail.thinSides,
        HOOK_DETAIL.safetyColor,
        true,
      ),
    );
  }
  // The barbell in the J-hooks, in front of the front uprights, plates outside them.
  const barRadius = OLYMPIC_BAR.shaftRadiusM;
  const faceZ = r.halfDepth + r.postSize * HALF;
  const barZ = faceZ + HOOK_DETAIL.plateThicknessM + barRadius + HOOK_DETAIL.barClearanceM;
  for (const sx of SIDES) {
    addJHook(sink, {
      x: sx * r.halfWidth,
      faceZ,
      barY: r.hookY,
      barZ,
      barRadius,
      width: r.postSize * HOOK_DETAIL.widthShare,
    });
  }
  sink.metal(olympicBar({ x: 0, y: r.hookY, z: barZ }, detail));
  r.bar.plateOffsets.forEach((offset, index) => {
    for (const side of SIDES) {
      sink.paint(
        bumperPlate(
          {
            at: { x: side * offset, y: r.hookY, z: barZ },
            axis: "x",
            direction: side,
            ring: index === 0 ? GYM_FINISH.accentOrange : GYM_FINISH.accentRed,
          },
          detail,
        ),
      );
    }
  });
  // Horn pegs on the rear uprights, outside, each with plates.
  const pegFrom = r.halfWidth + r.postSize * HALF;
  r.pegs.ys.forEach((y, level) => {
    for (const side of SIDES) {
      sink.metal(
        tube(
          { x: side * pegFrom, y, z: -r.halfDepth },
          { x: side * (pegFrom + r.pegs.lengthM), y, z: -r.halfDepth },
          r.pegs.radiusM,
          detail.thinSides,
          GYM_FINISH.chrome,
          true,
        ),
      );
      const plates = r.pegs.plates[level] ?? 0;
      for (let k = 0; k < plates; k += 1) {
        sink.paint(
          bumperPlate(
            {
              at: {
                x: side * (pegFrom + r.pegs.firstPlateM + k * PLATE.thicknessM),
                y,
                z: -r.halfDepth,
              },
              axis: "x",
              direction: side,
              ring: k === 0 ? GYM_FINISH.accentRed : GYM_FINISH.accentOrange,
            },
            detail,
          ),
        );
      }
    }
  });
}
