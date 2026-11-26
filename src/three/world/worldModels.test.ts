import { describe, expect, it, vi } from "vitest";

import { QUALITY_TIERS } from "@/config/quality";
import { WORLD_MODEL_IDS } from "@/config/models";

import { loadWorldModels } from "./worldModels";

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
