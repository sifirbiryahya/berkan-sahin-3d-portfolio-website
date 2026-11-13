import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { CV_DOWNLOAD } from "@/config/site";

import { about } from "./about";
import { cv } from "./cv";
import { aboutSchema, cvSchema, profileSchema, skillItemSchema } from "./schema";

const PUBLIC_DIR = path.join(process.cwd(), "public");
/** The real CV is tens of kilobytes; the old placeholder PDF was under one. */
const MIN_CV_BYTES = 10_000;

describe("content", () => {
  it("about content satisfies its schema", () => {
    expect(aboutSchema.safeParse(about).success).toBe(true);
  });

  it("cv content satisfies its schema", () => {
    expect(cvSchema.safeParse(cv).success).toBe(true);
  });

  it("holds the real CV: no section is a placeholder any more", () => {
    expect(cv.education.placeholder).toBe(false);
    expect(cv.experience.placeholder).toBe(false);
    expect(cv.skills.placeholder).toBe(false);
    expect(cv.hobbies.placeholder).toBe(false);
  });

  it("gives every skill, across the groups, an id of its own", () => {
    const ids = cv.skills.items.flatMap((group) => group.items.map((skill) => skill.id));

    expect(new Set(ids).size).toBe(ids.length);
  });

  it("points the CV download at a file that exists in public/", () => {
    expect(existsSync(path.join(PUBLIC_DIR, CV_DOWNLOAD.href))).toBe(true);
  });

  it("ships the real CV as that file, not a placeholder", () => {
    const file = path.join(PUBLIC_DIR, CV_DOWNLOAD.href);

    expect(readFileSync(file).subarray(0, 5).toString("latin1")).toBe("%PDF-");
    expect(statSync(file).size).toBeGreaterThan(MIN_CV_BYTES);
  });
});

describe("skillItemSchema", () => {
  const valid = { id: "ts", name: "TypeScript" };

  it("accepts a skill with or without a qualifier", () => {
    expect(skillItemSchema.safeParse(valid).success).toBe(true);
    expect(skillItemSchema.safeParse({ ...valid, detail: "B2" }).success).toBe(true);
  });

  it("rejects a blank qualifier", () => {
    expect(skillItemSchema.safeParse({ ...valid, detail: " " }).success).toBe(false);
  });

  it("rejects a blank name", () => {
    expect(skillItemSchema.safeParse({ ...valid, name: "   " }).success).toBe(false);
  });
});

describe("profileSchema", () => {
  const { profile } = cv;

  it.each(["0541 821 3640", "+905418213640", "+90 541 821 36 40 99 1", "telefon"])(
    "rejects the phone number %s",
    (phone) => {
      const bad = { ...profile, contact: { ...profile.contact, phone } };

      expect(profileSchema.safeParse(bad).success).toBe(false);
    },
  );

  it("rejects something that is not an e-mail address", () => {
    const bad = { ...profile, contact: { ...profile.contact, email: "berkan at example" } };

    expect(profileSchema.safeParse(bad).success).toBe(false);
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
