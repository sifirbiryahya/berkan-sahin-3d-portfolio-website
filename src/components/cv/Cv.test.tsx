import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { cv } from "@/content/cv";

import { EducationList } from "./EducationList";
import { ExperienceTimeline } from "./ExperienceTimeline";
import { SkillList } from "./SkillList";

describe("CV components", () => {
  it("lists every education entry in order", () => {
    render(<EducationList items={cv.education.items} />);

    const entries = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(entries).toHaveLength(cv.education.items.length);
    expect(entries[0]).toHaveTextContent("Üniversite Adı");
  });

  it("renders the experience timeline as an ordered list", () => {
    render(<ExperienceTimeline items={cv.experience.items} />);

    expect(within(screen.getByRole("list")).getAllByRole("listitem")).toHaveLength(
      cv.experience.items.length,
    );
    expect(screen.getAllByText("Şirket Adı").length).toBeGreaterThan(0);
  });

  it("gives each skill an accessible meter with its level", () => {
    render(<SkillList items={cv.skills.items} />);

    const meters = screen.getAllByRole("meter");
    expect(meters).toHaveLength(cv.skills.items.length);
    expect(screen.getByRole("meter", { name: "TypeScript" })).toHaveAttribute("value", "85");
  });
});
