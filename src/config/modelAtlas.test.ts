import { describe, expect, it } from "vitest";

import { estimateRoomTextureMegabytes } from "./budget";
import {
  MODEL_ATLAS,
  atlasFiles,
  atlasGroup,
  atlasUrls,
  estimateAtlasMegabytes,
  estimateLargestAtlasMegabytes,
} from "./modelAtlas";
import { QUALITY_TIERS } from "./quality";

const MEGABYTE = 1024 * 1024;
const BYTES_PER_PIXEL = 4;
const MIP_FACTOR = 4 / 3;
const megabytesOf = (...edges: number[]) =>
  edges.reduce((sum, edge) => sum + (edge ** 2 * BYTES_PER_PIXEL * MIP_FACTOR) / MEGABYTE, 0);

describe("the room atlas groups (one per room)", () => {
  const room = atlasGroup("room-about");

  it("has the sizes of the plan: colour 2048 / normal 1024 / orm 1024, and 1024 colour with no normal on low", () => {
    expect(room?.padding).toBe(16);
    expect(room?.sizes.medium).toEqual({ color: 2048, normal: 1024, orm: 1024 });
    expect(room?.sizes.high).toEqual({ color: 2048, normal: 1024, orm: 1024 });
    expect(room?.sizes.low.color).toBe(1024);
    expect(room?.sizes.low.normal).toBe(0);
  });

  it("names the files each tier loads (no normal map on low)", () => {
    expect(atlasUrls("room-about", "medium")).toEqual({
      color: "/models/atlas/room-about-color.webp",
      normal: "/models/atlas/room-about-normal.webp",
      orm: "/models/atlas/room-about-orm.webp",
    });
    expect(atlasUrls("room-about", "high")).toEqual(atlasUrls("room-about", "medium"));
    expect(atlasUrls("room-about", "low")).toEqual({
      color: "/models/atlas/room-about-color.low.webp",
      normal: null,
      orm: "/models/atlas/room-about-orm.webp",
    });
    expect(() => atlasUrls("nope", "low")).toThrow(/Unknown atlas group/);
  });

  it("writes every file a tier can ask for", () => {
    const written = atlasFiles("room-about").map(({ file }) => `/models/atlas/${file}`);
    for (const tier of QUALITY_TIERS) {
      const urls = atlasUrls("room-about", tier);
      for (const url of [urls.color, urls.normal, urls.orm]) {
        if (url !== null) expect(written, `${tier}: ${url}`).toContain(url);
      }
    }
  });

  it("keeps the layout in whole pixels on every atlas size", () => {
    const reference = Math.max(...QUALITY_TIERS.map((tier) => room?.sizes[tier].color ?? 0));
    for (const tier of QUALITY_TIERS) {
      for (const size of Object.values(room?.sizes[tier] ?? {})) {
        if (size === 0) continue;
        expect(((room?.tile ?? 0) * size) % reference, `${tier} ${size}`).toBe(0);
        expect(((room?.padding ?? 0) * size) % reference, `${tier} ${size}`).toBe(0);
      }
    }
    expect(Object.keys(MODEL_ATLAS.groups)).toContain("room-about");
  });
});

describe("estimateAtlasMegabytes", () => {
  it("counts colour, normal and orm with mip maps, and no normal map where the tier has none", () => {
    const groups = Object.keys(MODEL_ATLAS.groups);
    expect(estimateAtlasMegabytes("medium", ["room-about"])).toBeCloseTo(
      megabytesOf(2048, 1024, 1024),
      6,
    );
    expect(estimateAtlasMegabytes("high", ["room-about"])).toBeCloseTo(
      megabytesOf(2048, 1024, 1024),
      6,
    );
    expect(estimateAtlasMegabytes("low", ["room-about"])).toBeCloseTo(megabytesOf(1024, 1024), 6);
    expect(estimateAtlasMegabytes("medium")).toBeCloseTo(
      groups.length * megabytesOf(2048, 1024, 1024),
      6,
    );
  });

  it("can be limited to some groups", () => {
    expect(estimateAtlasMegabytes("medium", [])).toBe(0);
    expect(estimateAtlasMegabytes("medium", ["room-about"])).toBe(megabytesOf(2048, 1024, 1024));
  });

  it("is part of the room view's texture memory", () => {
    for (const tier of QUALITY_TIERS) {
      // One room's group at a time, not every room's.
      expect(estimateRoomTextureMegabytes(tier)).toBeGreaterThan(
        estimateLargestAtlasMegabytes(tier),
      );
    }
  });
});
