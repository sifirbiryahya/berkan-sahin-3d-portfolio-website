import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  BUDGET,
  budgetDrawCalls,
  budgetRoomTextureMegabytes,
  budgetRoomTriangles,
  budgetTriangles,
} from "@/config/budget";
import { QUALITY_TIERS } from "@/config/quality";

const SCRIPT = readFileSync(
  path.join(process.cwd(), "scripts", "measure-scene-budget.mjs"),
  "utf8",
);

describe("the draw call budget per quality tier (owner's rule, CLAUDE.md)", () => {
  it("is 120 on the low tier and 200 on medium and high", () => {
    expect(budgetDrawCalls("low")).toBe(120);
    expect(budgetDrawCalls("medium")).toBe(200);
    expect(budgetDrawCalls("high")).toBe(200);
  });

  it("is mirrored by scripts/measure-scene-budget.mjs, which checks the measured tier against it", () => {
    const match = /const BUDGET_CALLS = \{([^}]*)\};/.exec(SCRIPT);
    expect(match, "BUDGET_CALLS constant").not.toBeNull();
    const entries = Object.fromEntries(
      [...(match?.[1] ?? "").matchAll(/(\w+):\s*(\d+)/g)].map(([, tier, value]) => [
        tier,
        Number(value),
      ]),
    );
    for (const tier of QUALITY_TIERS) expect(entries[tier], tier).toBe(BUDGET.drawCalls[tier]);
    expect(SCRIPT).toContain("BUDGET_CALLS[measuredTier]");
    expect(SCRIPT).toContain("BUDGET_TRIANGLES[measuredTier]");
    const triangles = /const BUDGET_TRIANGLES = \{([^}]*)\};/.exec(SCRIPT);
    expect(triangles, "BUDGET_TRIANGLES constant").not.toBeNull();
    const perTier = Object.fromEntries(
      [...(triangles?.[1] ?? "").matchAll(/(\w+):\s*([\d_]+)/g)].map(([, tier, value]) => [
        tier,
        Number((value ?? "").replaceAll("_", "")),
      ]),
    );
    for (const tier of QUALITY_TIERS) expect(perTier[tier], tier).toBe(budgetTriangles(tier));
  });
});

describe("the triangle and room budgets per quality tier (docs/adr/0022)", () => {
  it("lets the desktop tiers hold 400k triangles and the phone tier 160k", () => {
    expect(budgetTriangles("low")).toBe(160_000);
    expect(budgetTriangles("medium")).toBe(400_000);
    expect(budgetTriangles("high")).toBe(400_000);
  });

  it("gives a room 60k triangles on the low tier and 120k on medium and high", () => {
    expect(budgetRoomTriangles("low")).toBe(60_000);
    expect(budgetRoomTriangles("medium")).toBe(120_000);
    expect(budgetRoomTriangles("high")).toBe(120_000);
  });

  it("gives the room view 122 MB of texture memory on medium and high, and keeps 60 MB on low", () => {
    expect(budgetRoomTextureMegabytes("low")).toBe(60);
    expect(budgetRoomTextureMegabytes("medium")).toBe(122);
    expect(budgetRoomTextureMegabytes("high")).toBe(122);
  });

  it("leaves the draw call limits exactly as the owner set them", () => {
    expect(BUDGET.drawCalls).toEqual({ low: 120, medium: 200, high: 200 });
  });
});
