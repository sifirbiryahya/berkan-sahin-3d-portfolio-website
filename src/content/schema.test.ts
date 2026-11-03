import { existsSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { CV_DOWNLOAD } from "@/config/site";

import { about } from "./about";
import { cv } from "./cv";
import { aboutSchema, cvSchema, skillItemSchema } from "./schema";

const PUBLIC_DIR = path.join(process.cwd(), "public");

describe("content", () => {
  it("about content satisfies its schema", () => {
    expect(aboutSchema.safeParse(about).success).toBe(true);
  });

  it("cv content satisfies its schema", () => {
    expect(cvSchema.safeParse(cv).success).toBe(true);
  });

  it("flags the sample CV sections as placeholders", () => {
    expect(cv.education.placeholder).toBe(true);
    expect(cv.experience.placeholder).toBe(true);
    expect(cv.skills.placeholder).toBe(true);
  });

  it("points the CV download at a file that exists in public/", () => {
    expect(existsSync(path.join(PUBLIC_DIR, CV_DOWNLOAD.href))).toBe(true);
  });
});

describe("skillItemSchema", () => {
  const valid = { id: "ts", name: "TypeScript", level: 85 };

  it("accepts a whole percentage", () => {
    expect(skillItemSchema.safeParse(valid).success).toBe(true);
  });

  it.each([-1, 101, 85.5, Number.NaN])("rejects level %s", (level) => {
    expect(skillItemSchema.safeParse({ ...valid, level }).success).toBe(false);
  });

  it("rejects a blank name", () => {
    expect(skillItemSchema.safeParse({ ...valid, name: "   " }).success).toBe(false);
  });
});

describe("cvSchema", () => {
  it("rejects a section without items", () => {
    const empty = { ...cv, education: { placeholder: false, items: [] } };

    expect(cvSchema.safeParse(empty).success).toBe(false);
  });
});

describe("aboutSchema", () => {
  it("rejects an unknown fact icon", () => {
    const bad = { ...about, facts: [{ id: "x", icon: "rocket", label: "x" }] };

    expect(aboutSchema.safeParse(bad).success).toBe(false);
  });
});
