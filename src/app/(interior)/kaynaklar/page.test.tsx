import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { markSettingsLinkFollowed } from "@/components/settings/followedLink";
import { ROUTES } from "@/config/routes";
import { MAIN_CONTENT_ID } from "@/config/site";
import {
  CREDIT_GROUPS,
  groupCredits,
  MODEL_CREDITS,
  modelCreditsPage,
} from "@/content/modelCredits";

import ModelCreditsPage, { metadata } from "./page";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
// The backdrop is a blur-placeholder image Next resolves at build time; jsdom has no such loader.
vi.mock("@/components/interior/InteriorBackdrop", () => ({ InteriorBackdrop: () => null }));

describe("the 3D model credits page", () => {
  it("has one h1 and lists every credited model under its heading", () => {
    render(<ModelCreditsPage />);

    expect(
      screen.getByRole("heading", { level: 1, name: modelCreditsPage.heading }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(
      CREDIT_GROUPS.map((group) => group.heading),
    );
    for (const { group, credits } of groupCredits(MODEL_CREDITS)) {
      const list = screen.getByRole("list", { name: group.heading });
      expect(within(list).getAllByRole("listitem")).toHaveLength(credits.length);
    }
    expect(screen.getAllByRole("listitem")).toHaveLength(MODEL_CREDITS.length);
  });

  it("says the licence and the change once per heading, for all the models under it", () => {
    render(<ModelCreditsPage />);

    for (const { group } of groupCredits(MODEL_CREDITS)) {
      const list = screen.getByRole("list", { name: group.heading });
      expect(list).toHaveAccessibleDescription(modelCreditsPage.groupNote);
    }
    expect(screen.getAllByText(modelCreditsPage.groupNote)).toHaveLength(CREDIT_GROUPS.length);
    expect(modelCreditsPage.groupNote).toContain(modelCreditsPage.licence.label);
  });

  it("links title and author of each model, in a new tab without opener or referrer", () => {
    render(<ModelCreditsPage />);

    const items = screen.getAllByRole("listitem");
    const ordered = groupCredits(MODEL_CREDITS).flatMap((entry) => entry.credits);
    ordered.forEach((credit, index) => {
      const item = items[index];
      if (!item) throw new Error("an item per credit");
      const hrefs = within(item)
        .getAllByRole("link")
        .map((link) => link.getAttribute("href"));
      expect(hrefs).toContain(credit.source);
      if (credit.authorUrl) expect(hrefs).toContain(credit.authorUrl);
      for (const link of within(item).getAllByRole("link")) {
        expect(link).toHaveAttribute("rel", "noopener noreferrer");
        expect(link).toHaveAttribute("target", "_blank");
      }
    });
  });

  it("links the licence text once, for the whole list", () => {
    render(<ModelCreditsPage />);

    const licences = screen
      .getAllByRole("link")
      .filter((link) => link.getAttribute("href") === modelCreditsPage.licence.url);
    expect(licences).toHaveLength(1);
    expect(licences[0]).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("focuses its content when opened from the settings panel, and only then", () => {
    // The page's <main> comes from the layout around it.
    const inLayout = (
      <main id={MAIN_CONTENT_ID} tabIndex={-1}>
        <ModelCreditsPage />
      </main>
    );
    const first = render(inLayout);
    expect(document.body).toHaveFocus();
    first.unmount();

    markSettingsLinkFollowed(true);
    render(inLayout);
    expect(screen.getByRole("main")).toHaveFocus();
  });

  it("has its own metadata path", () => {
    expect(metadata.alternates?.canonical).toBe(ROUTES.credits);
  });
});
