import { describe, expect, it } from "vitest";

import { estimateRoomTextureMegabytes } from "./budget";
import {
  MODEL_ATLAS,
  atlasFiles,
  atlasGroup,
  atlasUrls,
  estimateAtlasMegabytes,
} from "./modelAtlas";
import { QUALITY_TIERS } from "./quality";

const MEGABYTE = 1024 * 1024;
const BYTES_PER_PIXEL = 4;
const MIP_FACTOR = 4 / 3;
const megabytesOf = (...edges: number[]) =>
  edges.reduce((sum, edge) => sum + (edge ** 2 * BYTES_PER_PIXEL * MIP_FACTOR) / MEGABYTE, 0);

describe("the room atlas group", () => {
  const room = atlasGroup("room");

  it("has the sizes of the plan: colour 2048 / normal 1024 / orm 1024, and 1024 colour with no normal on low", () => {
    expect(room?.padding).toBe(16);
    expect(room?.sizes.medium).toEqual({ color: 2048, normal: 1024, orm: 1024 });
    expect(room?.sizes.high).toEqual({ color: 2048, normal: 1024, orm: 1024 });
    expect(room?.sizes.low.color).toBe(1024);
    expect(room?.sizes.low.normal).toBe(0);
  });

  it("names the files each tier loads (no normal map on low)", () => {
    expect(atlasUrls("room", "medium")).toEqual({
      color: "/models/atlas/room-color.webp",
      normal: "/models/atlas/room-normal.webp",
      orm: "/models/atlas/room-orm.webp",
    });
    expect(atlasUrls("room", "high")).toEqual(atlasUrls("room", "medium"));
    expect(atlasUrls("room", "low")).toEqual({
      color: "/models/atlas/room-color.low.webp",
      normal: null,
      orm: "/models/atlas/room-orm.webp",
    });
    expect(() => atlasUrls("nope", "low")).toThrow(/Unknown atlas group/);
  });

  it("writes every file a tier can ask for", () => {
    const written = atlasFiles("room").map(({ file }) => `/models/atlas/${file}`);
    for (const tier of QUALITY_TIERS) {
      const urls = atlasUrls("room", tier);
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
    expect(Object.keys(MODEL_ATLAS.groups)).toContain("room");
  });
});

describe("estimateAtlasMegabytes", () => {
  it("counts colour, normal and orm with mip maps, and no normal map where the tier has none", () => {
    expect(estimateAtlasMegabytes("medium")).toBeCloseTo(megabytesOf(2048, 1024, 1024), 6);
    expect(estimateAtlasMegabytes("high")).toBeCloseTo(megabytesOf(2048, 1024, 1024), 6);
    expect(estimateAtlasMegabytes("low")).toBeCloseTo(megabytesOf(1024, 1024), 6);
  });

  it("can be limited to some groups", () => {
    expect(estimateAtlasMegabytes("medium", [])).toBe(0);
    expect(estimateAtlasMegabytes("medium", ["room"])).toBe(estimateAtlasMegabytes("medium"));
  });

  it("is part of the room view's texture memory", () => {
    for (const tier of QUALITY_TIERS) {
      expect(estimateRoomTextureMegabytes(tier)).toBeGreaterThan(estimateAtlasMegabytes(tier));
    }
  });
});
