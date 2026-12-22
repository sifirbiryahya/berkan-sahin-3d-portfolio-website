import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { markSettingsLinkFollowed } from "@/components/settings/followedLink";
import { ROUTES } from "@/config/routes";
import { MAIN_CONTENT_ID } from "@/config/site";
import { MODEL_CREDITS, modelCreditsPage } from "@/content/modelCredits";

import ModelCreditsPage, { metadata } from "./page";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
// The backdrop is a blur-placeholder image Next resolves at build time; jsdom has no such loader.
vi.mock("@/components/interior/InteriorBackdrop", () => ({ InteriorBackdrop: () => null }));

describe("the 3D model credits page", () => {
  it("has one h1 and lists every credited model", () => {
    render(<ModelCreditsPage />);

    expect(
      screen.getByRole("heading", { level: 1, name: modelCreditsPage.heading }),
    ).toBeInTheDocument();
    const list = screen.getByRole("list", { name: modelCreditsPage.listLabel });
    expect(within(list).getAllByRole("listitem")).toHaveLength(MODEL_CREDITS.length);
  });

  it("links title, author and licence of each model, in a new tab without opener or referrer", () => {
    render(<ModelCreditsPage />);

    const items = within(
      screen.getByRole("list", { name: modelCreditsPage.listLabel }),
    ).getAllByRole("listitem");
    MODEL_CREDITS.forEach((credit, index) => {
      const item = items[index];
      if (!item) throw new Error("an item per credit");
      expect(item).toHaveTextContent(modelCreditsPage.modifiedNote);
      const hrefs = within(item)
        .getAllByRole("link")
        .map((link) => link.getAttribute("href"));
      expect(hrefs).toContain(credit.source);
      expect(hrefs).toContain(modelCreditsPage.licence.url);
      if (credit.authorUrl) expect(hrefs).toContain(credit.authorUrl);
      for (const link of within(item).getAllByRole("link")) {
        expect(link).toHaveAttribute("rel", "noopener noreferrer");
        expect(link).toHaveAttribute("target", "_blank");
      }
    });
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
