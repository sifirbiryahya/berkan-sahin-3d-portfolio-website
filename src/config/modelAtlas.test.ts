import { describe, expect, it } from "vitest";

import { estimateRoomTextureMegabytes } from "./budget";
import { DISTRICT_ATLAS_GROUPS } from "./models";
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
/** The districts' atlases stay in memory with the scene, also while a room is shown: at most this much (the fun fair's colour picture is most of it, docs/adr/0024). */
const DISTRICT_ATLAS_MAX_MB = { low: 10, medium: 34, high: 34 };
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
    const groups = Object.keys(MODEL_ATLAS.groups).filter((name) => name.startsWith("room-"));
    expect(estimateAtlasMegabytes("medium", ["room-about"])).toBeCloseTo(
      megabytesOf(2048, 1024, 1024),
      6,
    );
    expect(estimateAtlasMegabytes("high", ["room-about"])).toBeCloseTo(
      megabytesOf(2048, 1024, 1024),
      6,
    );
    expect(estimateAtlasMegabytes("low", ["room-about"])).toBeCloseTo(megabytesOf(1024, 1024), 6);
    // The rooms' groups are the big ones; the districts' (garden, park) are small (docs/adr/0022 addendum, stage 15E').
    expect(estimateAtlasMegabytes("medium", groups)).toBeCloseTo(
      groups.length * megabytesOf(2048, 1024, 1024),
      6,
    );
    expect(estimateAtlasMegabytes("medium", ["garden"])).toBeCloseTo(
      megabytesOf(1024, 512, 512),
      6,
    );
    expect(estimateAtlasMegabytes("medium", ["park"])).toBeCloseTo(megabytesOf(512, 256), 6);
    expect(estimateAtlasMegabytes("low", ["garden"])).toBeCloseTo(megabytesOf(512, 512), 6);
    expect(estimateAtlasMegabytes("low", ["park"])).toBeCloseTo(megabytesOf(256, 256), 6);
    // The fun fair's group is a colour picture alone (docs/adr/0024).
    expect(estimateAtlasMegabytes("medium", ["fair"])).toBeCloseTo(megabytesOf(2048), 6);
    expect(estimateAtlasMegabytes("low", ["fair"])).toBeCloseTo(megabytesOf(1024), 6);
    // The districts' pictures stay resident with the scene: they are held to a share of memory.
    for (const tier of QUALITY_TIERS) {
      expect(estimateAtlasMegabytes(tier, DISTRICT_ATLAS_GROUPS), tier).toBeLessThan(
        DISTRICT_ATLAS_MAX_MB[tier],
      );
    }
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
