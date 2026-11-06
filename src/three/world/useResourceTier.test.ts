import { describe, expect, it } from "vitest";

import { QUALITY_TIERS } from "@/config/quality";

import { followLockedTier } from "./useResourceTier";

describe("followLockedTier", () => {
  it("keeps the resources the world was built for while the tier is free", () => {
    for (const built of QUALITY_TIERS) {
      for (const live of QUALITY_TIERS) {
        expect(followLockedTier(built, live, false)).toBe(built);
      }
    }
  });

  it("follows the tier once it is locked", () => {
    for (const built of QUALITY_TIERS) {
      for (const live of QUALITY_TIERS) {
        expect(followLockedTier(built, live, true)).toBe(live);
      }
    }
  });
});
