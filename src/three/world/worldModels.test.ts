import { describe, expect, it, vi } from "vitest";

import { QUALITY_TIERS } from "@/config/quality";
import { DISTRICT_MODEL_IDS, WORLD_MODEL_IDS } from "@/config/models";

import { loadDistrictModels, loadWorldModels } from "./worldModels";

const loadModelSetMock = vi.hoisted(() => vi.fn());
vi.mock("../models/modelCache", () => ({ loadModelSet: loadModelSetMock }));

describe("loadWorldModels", () => {
  it("loads the world's models for the tier the world is built for", () => {
    for (const tier of QUALITY_TIERS) {
      loadModelSetMock.mockClear();
      loadWorldModels(tier);
      expect(loadModelSetMock).toHaveBeenCalledTimes(1);
      const [ids, onProgress, usedTier] = loadModelSetMock.mock.calls[0] ?? [];
      expect(ids).toBe(WORLD_MODEL_IDS);
      expect(typeof onProgress).toBe("function");
      expect(usedTier).toBe(tier);
    }
  });
});

describe("loadDistrictModels", () => {
  it("loads the districts' models for the tier, without reporting into the loading screen", () => {
    for (const tier of QUALITY_TIERS) {
      loadModelSetMock.mockClear();
      loadDistrictModels(tier);
      expect(loadModelSetMock).toHaveBeenCalledExactlyOnceWith(DISTRICT_MODEL_IDS, undefined, tier);
    }
  });
});
