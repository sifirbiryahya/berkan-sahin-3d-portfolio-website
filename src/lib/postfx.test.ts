import { describe, expect, it } from "vitest";

import { GLASS_BRIGHTNESS } from "@/config/builders";
import { POSTFX } from "@/config/postfx";
import { QUALITY, QUALITY_TIERS } from "@/config/quality";

import { estimatePostFxMegabytes, shouldRunPostProcessing } from "./postfx";

const MAX_RENDER_TARGET_MEGABYTES = 128;
/** A threshold this low would catch sunlit walls and wash the picture out. */
const MIN_THRESHOLD = 0.8;
const MAX_VIGNETTE_DARKNESS = 0.7;
/** Above this the glow veils the picture (round 2 raised it from 1 so the effect reads on a laptop). */
const MAX_BLOOM_INTENSITY = 1.5;
const NOTHING_ASKED = { fxOff: false, reducedMotion: false, reducedData: false } as const;

describe("shouldRunPostProcessing", () => {
  it("runs on the high tier when nothing was switched off", () => {
    expect(shouldRunPostProcessing({ tier: "high", ...NOTHING_ASKED })).toBe(true);
  });

  it("never runs on a tier without post-processing", () => {
    for (const tier of QUALITY_TIERS.filter((name) => !QUALITY[name].postprocessing)) {
      expect(shouldRunPostProcessing({ tier, ...NOTHING_ASKED })).toBe(false);
    }
  });

  it("is switched off by ?fx=off, reduced motion and reduced data, each on its own", () => {
    expect(shouldRunPostProcessing({ tier: "high", ...NOTHING_ASKED, fxOff: true })).toBe(false);
    expect(shouldRunPostProcessing({ tier: "high", ...NOTHING_ASKED, reducedMotion: true })).toBe(
      false,
    );
    expect(shouldRunPostProcessing({ tier: "high", ...NOTHING_ASKED, reducedData: true })).toBe(
      false,
    );
  });
});

describe("estimatePostFxMegabytes", () => {
  const FULL_HD_AT_ONE = { width: 1920, height: 1080, dpr: 1 };

  it("grows with the pixel count and with the multisampling", () => {
    const plain = estimatePostFxMegabytes(FULL_HD_AT_ONE, 0);
    expect(estimatePostFxMegabytes({ ...FULL_HD_AT_ONE, dpr: 1.5 }, 0)).toBeGreaterThan(plain);
    expect(estimatePostFxMegabytes(FULL_HD_AT_ONE, 4)).toBeGreaterThan(plain * 2);
  });

  it("keeps the configured setup under 128 MB on a 1440x900 canvas at the tier's pixel ratio cap", () => {
    const megabytes = estimatePostFxMegabytes({
      width: 1440,
      height: 900,
      dpr: QUALITY.high.dprMax,
    });
    expect(megabytes).toBeLessThan(MAX_RENDER_TARGET_MEGABYTES);
  });
});

describe("post-processing config", () => {
  it("has a bloom that stays low-key and a gentle vignette", () => {
    expect(POSTFX.bloom.intensity).toBeLessThanOrEqual(MAX_BLOOM_INTENSITY);
    expect(POSTFX.bloom.luminanceThreshold).toBeGreaterThan(MIN_THRESHOLD);
    expect(POSTFX.vignette.darkness).toBeLessThanOrEqual(MAX_VIGNETTE_DARKNESS);
  });

  it("lifts even the dimmest window pane above the bloom threshold", () => {
    expect(POSTFX.glassGain * GLASS_BRIGHTNESS.min).toBeGreaterThan(
      POSTFX.bloom.luminanceThreshold,
    );
  });

  it("only the high tier uses it", () => {
    expect(QUALITY.high.postprocessing).toBe(true);
    expect(QUALITY.medium.postprocessing).toBe(false);
  });
});
