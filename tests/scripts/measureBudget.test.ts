import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { BUDGET, budgetDrawCalls } from "@/config/budget";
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
    const triangles = /const BUDGET_TRIANGLES = ([\d_]+);/.exec(SCRIPT);
    expect(Number((triangles?.[1] ?? "").replaceAll("_", ""))).toBe(BUDGET.triangles);
  });
});
