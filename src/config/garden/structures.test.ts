import { describe, expect, it } from "vitest";

import { CHARACTER } from "../character";
import { GARDEN_PERGOLA } from "./structures";

/** Room between the tip of the longest wisteria cluster and the top of the character's head. */
const HEAD_MARGIN_M = 0.1;

describe("the pergola", () => {
  it("lets the character walk under its wisteria", () => {
    const { postHeight, beam, wisteria } = GARDEN_PERGOLA;
    const lowest = postHeight + beam.height - wisteria.length.max;
    expect(lowest).toBeGreaterThanOrEqual(CHARACTER.body.heightM + HEAD_MARGIN_M);
  });
});
