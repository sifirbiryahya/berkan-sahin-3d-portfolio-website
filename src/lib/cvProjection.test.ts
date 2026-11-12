import { describe, expect, it } from "vitest";

import { ROOM_SCREEN_TEXT } from "@/config/roomScreen";
import { cv } from "@/content/cv";

import { cvProjection, type ProjectionBlock } from "./cvProjection";

function textsOf(block: ProjectionBlock): string[] {
  switch (block.kind) {
    case "paragraph":
    case "bullet":
      return [block.text];
    case "entry":
      return [block.title, ...block.lines];
    case "group":
      return [block.label, block.text];
  }
}

describe("cvProjection", () => {
  const projection = cvProjection(cv);
  const everything = JSON.stringify(projection);

  it("names the owner, their title and where they are", () => {
    expect(projection.name).toBe(cv.profile.name);
    expect(projection.title).toContain(cv.profile.title);
    expect(projection.title).toContain(cv.profile.location);
  });

  it("carries the contact details: the whole CV is on the wall (docs/adr/0014)", () => {
    expect(projection.contact).toEqual([cv.profile.contact.email, cv.profile.contact.phone]);
  });

  it("has every section of the page, in reading order, under the page's headings", () => {
    expect(projection.sections.map((section) => section.id)).toEqual([
      "profile",
      "education",
      "experience",
      "skills",
      "hobbies",
    ]);
    expect(projection.sections.map((section) => section.heading)).toEqual([
      ROOM_SCREEN_TEXT.profile,
      ROOM_SCREEN_TEXT.education,
      ROOM_SCREEN_TEXT.experience,
      ROOM_SCREEN_TEXT.skills,
      ROOM_SCREEN_TEXT.hobbies,
    ]);
  });

  it("leaves nothing of the CV out", () => {
    const texts = projection.sections.flatMap((section) => section.blocks.flatMap(textsOf));
    const all = texts.join("\n");

    expect(all).toContain(cv.profile.goal);
    for (const item of cv.education.items) {
      expect(texts).toContain(item.degree);
      expect(texts).toContain(item.institution);
      if (item.period !== undefined) expect(texts).toContain(item.period);
    }
    for (const item of cv.experience.items) {
      expect(all).toContain(item.role);
      expect(all).toContain(item.company);
      expect(texts).toContain(item.period);
      for (const highlight of item.highlights ?? []) expect(texts).toContain(highlight);
    }
    for (const group of cv.skills.items) {
      expect(texts).toContain(group.name);
      for (const skill of group.items) {
        expect(all).toContain(skill.name);
        if (skill.detail !== undefined) expect(all).toContain(skill.detail);
      }
    }
    for (const hobby of cv.hobbies.items) expect(texts).toContain(hobby.label);
  });

  it("drops a section with nothing in it", () => {
    const bare = cvProjection({ ...cv, hobbies: { placeholder: false, items: [] } });

    expect(bare.sections.map((section) => section.id)).not.toContain("hobbies");
  });

  it("is plain data: the same CV gives the same projection", () => {
    expect(JSON.stringify(cvProjection(cv))).toBe(everything);
  });
});
