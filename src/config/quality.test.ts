import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { estimatePostFxMegabytes } from "@/lib/postfx";

import { BUDGET, estimateTextureMegabytes } from "./budget";
import { ENVIRONMENT, pmremTargetSize } from "./lighting";
import { TEXTURES } from "./materials";
import {
  DEFAULT_QUALITY,
  QUALITY,
  QUALITY_TIERS,
  TOUCH_QUALITY,
  HIGH_TIER_REQUIREMENTS,
  automaticTier,
  canReachHighTier,
  lowerQuality,
  qualityPlan,
  raiseQuality,
  settingChange,
  type AutomaticStep,
  type QualityPlan,
  type QualityTier,
} from "./quality";
import { QUALITY_SETTING_VALUES, type QualitySetting } from "./settings";

describe("quality tiers", () => {
  it("get richer from low to high", () => {
    for (const key of ["dprMax", "shadowMapSize", "anisotropy", "cloudCount"] as const) {
      expect(QUALITY.low[key]).toBeLessThanOrEqual(QUALITY.medium[key]);
      expect(QUALITY.medium[key]).toBeLessThanOrEqual(QUALITY.high[key]);
    }
    expect(QUALITY.low.foliageScale).toBeLessThan(QUALITY.medium.foliageScale);
  });

  it("only the high tier has post-processing, and low has no shadows", () => {
    expect(QUALITY_TIERS.filter((tier) => QUALITY[tier].postprocessing)).toEqual(["high"]);
    expect(QUALITY.low.shadowMapSize).toBe(0);
  });

  it("starts on medium (desktop) and low (touch)", () => {
    expect(DEFAULT_QUALITY).toBe("medium");
    expect(TOUCH_QUALITY).toBe("low");
  });

  it("steps down to the floor and up to the ceiling", () => {
    expect(lowerQuality("high")).toBe("medium");
    expect(lowerQuality("medium")).toBe("low");
    expect(lowerQuality("low")).toBe("low");
    expect(raiseQuality("low", false)).toBe("medium");
    expect(raiseQuality("medium", false)).toBe("high");
    expect(raiseQuality("high", false)).toBe("high");
  });

  it("never steps up on a touch device", () => {
    for (const tier of QUALITY_TIERS) expect(raiseQuality(tier, true)).toBe(tier);
  });

  describe("the step up to high needs a capable device", () => {
    const { minDeviceMemoryGb, minMaxTextureSize } = HIGH_TIER_REQUIREMENTS;
    const capable = { deviceMemoryGb: minDeviceMemoryGb, maxTextureSize: minMaxTextureSize };

    it("passes a device with enough memory and a large maximum texture size", () => {
      expect(canReachHighTier(capable)).toBe(true);
      expect(raiseQuality("medium", false, capable)).toBe("high");
    });

    it("treats an unknown memory size (not every browser reports it) as capable", () => {
      expect(canReachHighTier({ ...capable, deviceMemoryGb: undefined })).toBe(true);
    });

    it("refuses a device that reports little memory", () => {
      const weak = { ...capable, deviceMemoryGb: minDeviceMemoryGb - 1 };
      expect(canReachHighTier(weak)).toBe(false);
      expect(raiseQuality("medium", false, weak)).toBe("medium");
    });

    it("refuses a GPU with a small maximum texture size", () => {
      const weak = { ...capable, maxTextureSize: minMaxTextureSize - 1 };
      expect(canReachHighTier(weak)).toBe(false);
      expect(raiseQuality("medium", false, weak)).toBe("medium");
    });

    it("still lets low rise to medium on such a device, and keeps the other rules", () => {
      const weak = { deviceMemoryGb: 1, maxTextureSize: 2048 };
      expect(raiseQuality("low", false, weak)).toBe("medium");
      expect(raiseQuality("high", false, weak)).toBe("high");
      expect(raiseQuality("medium", true, capable)).toBe("medium");
    });
  });
});

describe("qualityPlan (the setting, the URL override and the device)", () => {
  const AUTO_DESKTOP: QualityPlan = {
    start: "medium",
    locked: false,
    allowStepUp: true,
    allowStepDown: true,
  };
  const AUTO_TOUCH: QualityPlan = {
    start: "low",
    locked: false,
    allowStepUp: false,
    allowStepDown: true,
  };
  const manual = (start: QualityTier): QualityPlan => ({
    start,
    locked: true,
    allowStepUp: false,
    allowStepDown: false,
  });
  const fromUrl = (start: QualityTier): QualityPlan => ({
    start,
    locked: false,
    allowStepUp: false,
    allowStepDown: true,
  });

  const table: [string, QualitySetting, QualityTier | null, boolean, QualityPlan][] = [
    ["auto, desktop", "auto", null, false, AUTO_DESKTOP],
    ["auto, touch", "auto", null, true, AUTO_TOUCH],
    ["low, desktop", "low", null, false, manual("low")],
    ["medium, touch", "medium", null, true, manual("medium")],
    ["high, desktop", "high", null, false, manual("high")],
    ["high, touch (the visitor's own choice)", "high", null, true, manual("high")],
    ["auto + ?quality=high", "auto", "high", false, fromUrl("high")],
    ["auto + ?quality=low, touch", "auto", "low", true, fromUrl("low")],
    ["low + ?quality=high: the URL wins", "low", "high", false, fromUrl("high")],
    ["high + ?quality=low: the URL wins", "high", "low", false, fromUrl("low")],
  ];

  it.each(table)("%s", (_name, setting, override, touch, expected) => {
    expect(qualityPlan({ setting, override, touch })).toEqual(expected);
  });

  it("covers every value of the setting", () => {
    const covered = new Set(table.map((row) => row[1]));
    for (const value of QUALITY_SETTING_VALUES) expect(covered.has(value)).toBe(true);
  });

  it("only a manual tier is locked, and a locked tier allows no automatic step", () => {
    for (const setting of QUALITY_SETTING_VALUES) {
      for (const override of [null, ...QUALITY_TIERS]) {
        for (const touch of [false, true]) {
          const plan = qualityPlan({ setting, override, touch });
          expect(plan.locked).toBe(setting !== "auto" && override === null);
          if (plan.locked) {
            expect(plan.allowStepUp || plan.allowStepDown).toBe(false);
          }
        }
      }
    }
  });
});

describe("automaticTier (what the performance monitor may do)", () => {
  const free = qualityPlan({ setting: "auto", override: null, touch: false });
  const locked = qualityPlan({ setting: "medium", override: null, touch: false });
  const url = qualityPlan({ setting: "auto", override: "medium", touch: false });
  const steps: AutomaticStep[] = ["decline", "incline", "fallback"];

  it("steps like it always did when nothing is locked", () => {
    expect(automaticTier("decline", "high", free, false, null)).toBe("medium");
    expect(automaticTier("decline", "low", free, false, null)).toBe("low");
    expect(automaticTier("incline", "low", free, false, null)).toBe("medium");
    expect(automaticTier("incline", "medium", free, false, null)).toBe("high");
    expect(automaticTier("fallback", "high", free, false, null)).toBe("medium");
    expect(automaticTier("fallback", "medium", free, false, null)).toBe("medium");
  });

  it("never moves a locked tier, whatever the monitor says", () => {
    for (const step of steps) {
      for (const tier of QUALITY_TIERS) {
        expect(automaticTier(step, tier, locked, false, null)).toBe(tier);
      }
    }
  });

  it("with a URL override only the step down is left", () => {
    expect(automaticTier("incline", "medium", url, false, null)).toBe("medium");
    expect(automaticTier("decline", "medium", url, false, null)).toBe("low");
    expect(automaticTier("fallback", "high", url, false, null)).toBe("medium");
  });

  it("keeps the device rules of the step up", () => {
    const weak = { deviceMemoryGb: 1, maxTextureSize: 2048 };
    expect(automaticTier("incline", "medium", free, false, weak)).toBe("medium");
    const touch = qualityPlan({ setting: "auto", override: null, touch: true });
    expect(automaticTier("incline", "low", touch, true, null)).toBe("low");
  });
});

describe("settingChange (the setting changes while the scene runs)", () => {
  const base = { override: null, touch: false, current: "medium" } as const;

  it("applies a manual tier at once", () => {
    expect(settingChange({ ...base, previous: "auto", setting: "low" })).toEqual({
      quality: "low",
      dropOverride: false,
    });
    expect(settingChange({ ...base, previous: "low", setting: "high" }).quality).toBe("high");
  });

  it("leaves the tier alone when it already matches, and for Otomatik", () => {
    expect(settingChange({ ...base, previous: "high", setting: "medium" }).quality).toBeNull();
    expect(settingChange({ ...base, previous: "low", setting: "auto", current: "low" })).toEqual({
      quality: null,
      dropOverride: false,
    });
  });

  it("a change replaces the URL override for the session", () => {
    expect(settingChange({ ...base, override: "high", previous: "auto", setting: "low" })).toEqual({
      quality: "low",
      dropOverride: true,
    });
    // ...even back to Otomatik: the URL no longer holds the tier.
    expect(settingChange({ ...base, override: "high", previous: "low", setting: "auto" })).toEqual({
      quality: null,
      dropOverride: true,
    });
  });

  it("the first look keeps the URL override, and catches up with a saved manual tier", () => {
    expect(settingChange({ ...base, override: "high", previous: null, setting: "low" })).toEqual({
      quality: null,
      dropOverride: false,
    });
    expect(settingChange({ ...base, previous: null, setting: "low" }).quality).toBe("low");
    expect(settingChange({ ...base, previous: null, setting: "auto" }).quality).toBeNull();
  });
});

describe("texture memory", () => {
  it("every tier fits the budget, the shadow map included", () => {
    for (const tier of QUALITY_TIERS) {
      expect(estimateTextureMegabytes(tier)).toBeLessThanOrEqual(BUDGET.textureMegabytes);
    }
  });

  it("grows with the tier", () => {
    expect(estimateTextureMegabytes("low")).toBeLessThan(estimateTextureMegabytes("medium"));
    expect(estimateTextureMegabytes("medium")).toBeLessThan(estimateTextureMegabytes("high"));
  });

  it("the composer's render targets stay within their budget at the reference canvas", () => {
    expect(estimatePostFxMegabytes(BUDGET.postFxReference)).toBeLessThanOrEqual(
      BUDGET.postFxMegabytes,
    );
  });

  it("the high tier as a whole (textures, shadow map, composer) stays under its ceiling", () => {
    const total =
      estimateTextureMegabytes("high") + estimatePostFxMegabytes(BUDGET.postFxReference);
    expect(total).toBeLessThanOrEqual(BUDGET.highTierMegabytes);
    // The ceiling is documented in docs/adr/0011: do not let it drift far above what is used.
    expect(BUDGET.highTierMegabytes - total).toBeLessThan(BUDGET.textureMegabytes);
  });

  it("the environment's cube edges are powers of two (the stand-in must match the PMREM's size)", () => {
    for (const size of Object.values(ENVIRONMENT.size)) {
      expect(2 ** Math.round(Math.log2(size))).toBe(size);
      expect(pmremTargetSize(size).height).toBe(4 * size);
    }
  });

  it("the high tier's soft shadows use the finer 2048 map and still fit (docs/adr/0017)", () => {
    expect(QUALITY.high.shadowMapSize).toBe(2048);
    expect(estimateTextureMegabytes("high")).toBeLessThanOrEqual(BUDGET.textureMegabytes);
  });

  it("the configured sizes match the files in public/textures", async () => {
    const { default: sharp } = await import("sharp");
    for (const texture of Object.values(TEXTURES)) {
      const files = [texture.color, "normal" in texture ? texture.normal : undefined];
      for (const url of files) {
        if (!url) continue;
        const meta = await sharp(path.join(process.cwd(), "public", url)).metadata();
        expect({ width: meta.width, height: meta.height }).toEqual(texture.pixels);
      }
    }
  });

  it("the texture files stay within their size budget", () => {
    let total = 0;
    for (const texture of Object.values(TEXTURES)) {
      for (const url of [texture.color, "normal" in texture ? texture.normal : undefined]) {
        if (url) total += readFileSync(path.join(process.cwd(), "public", url)).length;
      }
    }
    expect(total / 1024).toBeLessThanOrEqual(BUDGET.textureFilesKilobytes);
  });
});
