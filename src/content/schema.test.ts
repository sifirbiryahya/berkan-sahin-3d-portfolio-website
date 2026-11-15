import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { CV_DOWNLOAD } from "@/config/site";

import { about } from "./about";
import { cv } from "./cv";
import { privacy } from "./privacy";
import { aboutSchema, cvSchema, privacySchema, profileSchema, skillItemSchema } from "./schema";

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

describe("privacySchema", () => {
  it("accepts the real privacy text, which is final (not a placeholder)", () => {
    expect(privacySchema.safeParse(privacy).success).toBe(true);
    expect(privacy.placeholder).toBe(false);
  });

  it("gives every section an id of its own and at least one paragraph", () => {
    const ids = privacy.sections.map((section) => section.id);

    expect(new Set(ids).size).toBe(ids.length);
    for (const section of privacy.sections) expect(section.paragraphs.length).toBeGreaterThan(0);
  });

  it("tells what the site really does: the form, the e-mail service, settings and hosting", () => {
    const text = JSON.stringify(privacy);

    for (const word of ["Resend", "localStorage", "Vercel", "KVKK", "çerez"]) {
      expect(text).toContain(word);
    }
  });

  it("rejects a section without paragraphs", () => {
    const bad = { ...privacy, sections: [{ id: "x", heading: "x", paragraphs: [] }] };

    expect(privacySchema.safeParse(bad).success).toBe(false);
  });

  it("rejects an update date that is not a calendar day", () => {
    expect(privacySchema.safeParse({ ...privacy, updatedAt: "15 Kasım 2026" }).success).toBe(false);
    expect(privacySchema.safeParse({ ...privacy, updatedAt: "2026-13-40" }).success).toBe(false);
  });
});
