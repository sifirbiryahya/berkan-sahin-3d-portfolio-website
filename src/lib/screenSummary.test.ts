import { describe, expect, it } from "vitest";

import { cv } from "@/content/cv";

import { screenSummary } from "./screenSummary";

describe("screenSummary", () => {
  const summary = screenSummary(cv);

  it("names the owner and their title", () => {
    expect(summary.name).toBe(cv.profile.name);
    expect(summary.title).toBe(cv.profile.title);
  });

  it("has one row each for the degree, the latest experience and the skills", () => {
    expect(summary.rows.map((row) => row.id)).toEqual(["education", "experience", "skills"]);
    expect(summary.rows[0]?.value).toContain("Yalova Üniversitesi");
    expect(summary.rows[1]?.value).toContain("Tersan Shipyard");
  });

  it("names the first skill of every group", () => {
    const skills = summary.rows.find((row) => row.id === "skills")?.value ?? "";

    for (const group of cv.skills.items) {
      expect(skills).toContain(group.items[0]?.name);
    }
  });

  it("never carries the contact details", () => {
    const everything = JSON.stringify(summary);

    expect(everything).not.toContain(cv.profile.contact.email);
    expect(everything).not.toContain(cv.profile.contact.phone);
    expect(everything).not.toMatch(/\d{3} \d{3}/);
  });

  it("keeps to the limits it is given", () => {
    const short = screenSummary(cv, { maxRows: 2, maxSkills: 2, separator: ", " });

    expect(short.rows).toHaveLength(2);
    const two = screenSummary(cv, { maxRows: 3, maxSkills: 2, separator: ", " });
    expect(two.rows[2]?.value.split(", ")).toHaveLength(2);
  });
});
