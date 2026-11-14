import { MONKEY_BARS, MONKEY_BARS_RUNG_Y, PLAYGROUND_COLORS } from "@/config/park";

import { block } from "../parts/style";

import { bar, emptyPlaygroundParts, type PlaygroundParts } from "./parts";

/** Where the rungs are along the rails (x from the middle), one every `rungSpacing`. */
export function rungPositions(): number[] {
  const { length, rungSpacing } = MONKEY_BARS;
  const count = Math.floor(length / rungSpacing) + 1;
  const first = -((count - 1) * rungSpacing) / 2;
  return Array.from({ length: count }, (_, index) => first + index * rungSpacing);
}

/**
 * The monkey bars, rails along x, centred on the item: two A-frames at the ends (painted), two
 * rails (painted) with a rung across every `rungSpacing` (timber, where the hands hold at
 * `heightM`) and a two-tier step at the west end (timber).
 */
export function monkeyBarsParts(): PlaygroundParts {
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
    }
  }
  for (const side of [-1, 1]) {
    parts.paint.push(
      block({
        size: { x: length + railSize, y: railSize, z: railSize },
        at: { x: 0, y: heightM, z: side * railSpread },
        surface: null,
        color: PLAYGROUND_COLORS.frameDark,
      }),
    );
  }
  for (const x of rungPositions()) {
    parts.wood.push(
      block({
        size: { x: rungSize, y: rungSize, z: railSpread * 2 },
        at: { x, y: MONKEY_BARS_RUNG_Y, z: 0 },
        surface: "timber",
        color: PLAYGROUND_COLORS.wood,
      }),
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
