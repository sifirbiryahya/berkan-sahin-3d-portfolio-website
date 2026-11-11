import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { cv } from "@/content/cv";

import { ContactBlock } from "./ContactBlock";
import { EducationList } from "./EducationList";
import { ExperienceTimeline } from "./ExperienceTimeline";
import { HobbyList } from "./HobbyList";
import { ProfileSummary } from "./ProfileSummary";
import { SkillList } from "./SkillList";

describe("CV components", () => {
  it("lists every education entry in order", () => {
    render(<EducationList items={cv.education.items} />);

    const entries = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(entries).toHaveLength(cv.education.items.length);
    expect(entries[0]).toHaveTextContent("Yalova Üniversitesi");
  });

  it("shows a period only where the content has one", () => {
    render(
      <EducationList
        items={[
          { id: "a", degree: "Bölüm", institution: "Okul" },
          { id: "b", degree: "Program", institution: "Okul", period: "2021" },
        ]}
      />,
    );

    const [first, second] = screen.getAllByRole("listitem");
    expect(first).not.toHaveTextContent(/\d{4}/);
    expect(second).toHaveTextContent("2021");
  });

  it("renders the experience timeline with what the work consisted of", () => {
    render(<ExperienceTimeline items={cv.experience.items} />);

    expect(screen.getByText("Tersan Shipyard")).toBeInTheDocument();
    const highlights = cv.experience.items[0]?.highlights ?? [];
    expect(highlights.length).toBeGreaterThan(0);
    for (const highlight of highlights) {
      expect(screen.getByText(highlight)).toBeInTheDocument();
    }
  });

  it("groups the skills under a heading each, without levels", () => {
    render(<SkillList groups={cv.skills.items} />);

    expect(screen.getAllByRole("heading", { level: 3 })).toHaveLength(cv.skills.items.length);
    expect(screen.getByText("Docker")).toBeInTheDocument();
    expect(screen.getByText("İngilizce: B2")).toBeInTheDocument();
    expect(screen.queryByRole("meter")).not.toBeInTheDocument();
  });

  it("lists the hobbies", () => {
    render(<HobbyList items={cv.hobbies.items} />);

    expect(screen.getAllByRole("listitem")).toHaveLength(cv.hobbies.items.length);
  });

  it("introduces the owner with name, title and goal", () => {
    render(<ProfileSummary profile={cv.profile} />);

    expect(screen.getByText(cv.profile.name)).toBeInTheDocument();
    expect(screen.getByText(cv.profile.title)).toBeInTheDocument();
    expect(screen.getByText(cv.profile.goal)).toBeInTheDocument();
  });

  it("offers the e-mail address and the phone number as visible links", () => {
    render(<ContactBlock profile={cv.profile} />);

    const { email, phone } = cv.profile.contact;
    expect(screen.getByRole("link", { name: email })).toHaveAttribute("href", `mailto:${email}`);
    expect(screen.getByRole("link", { name: phone })).toHaveAttribute("href", "tel:+905418213640");
    expect(screen.getByText(cv.profile.location)).toBeInTheDocument();
  });
});
