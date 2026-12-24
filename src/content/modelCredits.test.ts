import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { MODEL_MANIFEST } from "@/config/models";

import { groupCredits, MODEL_CREDITS, modelCreditSchema } from "./modelCredits";

const LICENSES = readFileSync(path.join(process.cwd(), "public", "models", "LICENSES.md"), "utf8");
const CC_BY = "cc-by-4.0";

/** The row of LICENSES.md that lists a baked file. */
function licenseRow(pack: string, id: string): string | undefined {
  return LICENSES.split("\n").find((line) => line.includes(`${pack}/${id}.glb`));
}

describe("MODEL_CREDITS", () => {
  it("credits every CC BY model of the manifest, and only those", () => {
    const credited = MODEL_CREDITS.flatMap((credit) => credit.ids).sort();
    const ccBy = MODEL_MANIFEST.filter((entry) => entry.licence === CC_BY)
      .map((entry) => entry.id)
      .sort();
    expect(ccBy.length).toBeGreaterThan(0);
    expect(credited).toEqual(ccBy);
  });

  it("matches the LICENSES.md row of every model: author, source link and the licence", () => {
    for (const credit of MODEL_CREDITS) {
      for (const id of credit.ids) {
        const entry = MODEL_MANIFEST.find((row) => row.id === id);
        const row = licenseRow(entry?.pack ?? "", id);
        expect(row, id).toBeDefined();
        expect(row, id).toContain(credit.author);
        expect(row, id).toContain(credit.source);
        if (credit.authorUrl) expect(row, id).toContain(credit.authorUrl);
        expect(row, id).toContain("CC BY 4.0");
      }
    }
  });

  it("puts every credit under one of the two headings", () => {
    const groups = groupCredits(MODEL_CREDITS);
    expect(groups.map(({ group }) => group.heading)).toEqual(["Spor salonu", "Lunapark"]);
    expect(groups.flatMap(({ credits }) => credits)).toHaveLength(MODEL_CREDITS.length);
  });

  it("refuses a credit whose ids have an unknown prefix, or two different ones", () => {
    const good = MODEL_CREDITS[0];
    for (const ids of [["pier-boat"], ["gym-locker", "fair-tent"]]) {
      expect(modelCreditSchema.safeParse({ ...good, ids }).success).toBe(false);
    }
  });

  it("refuses links that are not Sketchfab's and a licence that is not CC BY 4.0", () => {
    const good = MODEL_CREDITS[0];
    expect(good).toBeDefined();
    const bad = [
      { ...good, source: "https://example.com/3d-models/x" },
      { ...good, authorUrl: "javascript:alert(1)" },
      { ...good, license: "CC-BY-NC-4.0" },
      { ...good, ids: [] },
    ];
    for (const credit of bad) expect(modelCreditSchema.safeParse(credit).success).toBe(false);
  });
});
