import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { BUDGET, estimateTextureMegabytes } from "./budget";
import { TEXTURES } from "./materials";
import {
  DEFAULT_QUALITY,
  QUALITY,
  QUALITY_TIERS,
  TOUCH_QUALITY,
  lowerQuality,
  raiseQuality,
} from "./quality";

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

  it("the old 2048 shadow map would have been over budget (the reason for 1536)", () => {
    const shadowMegabytes = (size: number) => (size * size * 4) / (1024 * 1024);
    const withOld =
      estimateTextureMegabytes("high") -
      shadowMegabytes(QUALITY.high.shadowMapSize) +
      shadowMegabytes(2048);
    expect(withOld).toBeGreaterThan(BUDGET.textureMegabytes);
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
