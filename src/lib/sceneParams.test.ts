import { describe, expect, it } from "vitest";

import { parseFxOff, parseQualityOverride } from "./sceneParams";

describe("parseQualityOverride", () => {
  it("accepts the three tiers, with or without a leading question mark", () => {
    expect(parseQualityOverride("?quality=low")).toBe("low");
    expect(parseQualityOverride("quality=medium")).toBe("medium");
    expect(parseQualityOverride("?a=1&quality=high&b=2")).toBe("high");
  });

  it("ignores a missing, empty or invalid value", () => {
    for (const search of [
      "",
      "?",
      "?quality=",
      "?quality=ultra",
      "?quality=HIGH",
      "?quality=%00",
    ]) {
      expect(parseQualityOverride(search)).toBeNull();
    }
    expect(parseQualityOverride("?quality[]=high")).toBeNull();
  });

  it("uses the first value when the parameter repeats", () => {
    expect(parseQualityOverride("?quality=low&quality=high")).toBe("low");
    expect(parseQualityOverride("?quality=nope&quality=high")).toBeNull();
  });
});

describe("parseFxOff", () => {
  it("is true only for fx=off", () => {
    expect(parseFxOff("?fx=off")).toBe(true);
    expect(parseFxOff("?quality=high&fx=off")).toBe(true);
  });

  it("is false for anything else", () => {
    for (const search of ["", "?fx=", "?fx=on", "?fx=OFF", "?fx=off%20", "?quality=high"]) {
      expect(parseFxOff(search)).toBe(false);
    }
  });
});
