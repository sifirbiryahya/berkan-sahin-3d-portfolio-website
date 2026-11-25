import {
  MONKEY_BARS,
  MONKEY_BARS_RUNG_Y,
  PLAYGROUND_COLORS,
  PLAYGROUND_DETAIL,
  type PlaygroundDetail,
} from "@/config/park";

import { tube } from "../gym/kit";
import { block } from "../parts/style";

import { boltHead } from "./hardware";
import { bar, emptyPlaygroundParts, type PlaygroundParts } from "./parts";

/** Where the rungs are along the rails (x from the middle), one every `rungSpacing`. */
export function rungPositions(): number[] {
  const { length, rungSpacing } = MONKEY_BARS;
  const count = Math.floor(length / rungSpacing) + 1;
  const first = -((count - 1) * rungSpacing) / 2;
  return Array.from({ length: count }, (_, index) => first + index * rungSpacing);
}

/**
 * The monkey bars, rails along x, centred on the item: two A-frames at the ends (painted navy,
 * bolted to the rails), two stainless rails with a stainless round rung across every `rungSpacing`
 * (where the hands hold at `MONKEY_BARS_RUNG_Y`) and a two-tier timber step at the west end.
 */
export function monkeyBarsParts(detail: PlaygroundDetail): PlaygroundParts {
  const { length, heightM, railSize, railSpread, rungSize, legSpread, legSize, step } = MONKEY_BARS;
  const parts = emptyPlaygroundParts();
  for (const end of [-1, 1]) {
    const x = (end * length) / 2;
    for (const side of [-1, 1]) {
      parts.paint.push(
        bar(
          { x, y: 0, z: side * legSpread },
          { x, y: heightM, z: side * railSpread },
          legSize,
          PLAYGROUND_COLORS.frame,
          false,
        ),
      );
      if (detail.bolts) {
        // Two bolts through the rail and the leg's top, on the rail's outer face.
        for (const dx of [-legSize * MONKEY_BARS.boltSpread, legSize * MONKEY_BARS.boltSpread]) {
          parts.metal.push(
            boltHead(
              { x: x + dx, y: heightM, z: side * (railSpread + railSize / 2) },
              "z",
              side === 1 ? 1 : -1,
            ),
          );
        }
      }
    }
  }
  for (const side of [-1, 1]) {
    parts.metal.push(
      tube(
        { x: -(length + railSize) / 2, y: heightM, z: side * railSpread },
        { x: (length + railSize) / 2, y: heightM, z: side * railSpread },
        railSize / 2,
        PLAYGROUND_DETAIL.tubeSides,
        PLAYGROUND_COLORS.steel,
        true,
      ),
    );
  }
  for (const x of rungPositions()) {
    parts.metal.push(
      tube(
        { x, y: MONKEY_BARS_RUNG_Y, z: -railSpread },
        { x, y: MONKEY_BARS_RUNG_Y, z: railSpread },
        rungSize / 2,
        PLAYGROUND_DETAIL.tubeSides,
        PLAYGROUND_COLORS.steel,
        true,
      ),
    );
  }
  // The step: a tall block against the end, a low one in front of it (two stairs).
  const stepX = -(length / 2 + step.gap + step.length / 2);
  const tier = step.length / 2;
  const lower = step.height / 2;
  parts.wood.push(
    block({
      size: { x: tier, y: step.height, z: step.width },
      at: { x: stepX + tier / 2, y: step.height / 2, z: 0 },
      surface: "timber",
      color: PLAYGROUND_COLORS.wood,
      omit: ["ny"],
    }),
    block({
      size: { x: tier, y: lower, z: step.width },
      at: { x: stepX - tier / 2, y: lower / 2, z: 0 },
      surface: "timber",
      color: PLAYGROUND_COLORS.wood,
      omit: ["ny"],
    }),
  );
  return parts;
}
