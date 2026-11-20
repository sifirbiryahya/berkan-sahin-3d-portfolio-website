import { describe, expect, it } from "vitest";

import { INTERACTION } from "@/config/interaction";

import { districtLabelAllowed } from "./districtLabelRule";

const { insideRangeM } = INTERACTION.labels;

describe("districtLabelAllowed", () => {
  it("shows every label on the square, however far", () => {
    expect(districtLabelAllowed("lunapark", null, insideRangeM * 3, 1)).toBe(true);
  });

  it("hides the label of the district the character is in", () => {
    expect(districtLabelAllowed("lunapark", "lunapark", 1, 1)).toBe(false);
  });

  it("shows the other labels inside a district only within range", () => {
    expect(districtLabelAllowed("park", "lunapark", insideRangeM - 1, 1)).toBe(true);
    expect(districtLabelAllowed("park", "lunapark", insideRangeM + 1, 1)).toBe(false);
  });

  it("grows the range with the screen's fit scale", () => {
    expect(districtLabelAllowed("park", "lunapark", insideRangeM + 1, 2)).toBe(true);
    expect(districtLabelAllowed("park", "lunapark", insideRangeM * 2 + 1, 2)).toBe(false);
  });
});
