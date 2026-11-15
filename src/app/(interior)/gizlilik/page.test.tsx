import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ROUTES } from "@/config/routes";
import { privacy } from "@/content/privacy";
import { formatLongDate } from "@/lib/formatDate";
import { useRoomStore } from "@/store/room";

import PrivacyPage, { metadata } from "./page";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
// The backdrop is a blur-placeholder image Next resolves at build time; jsdom has no such loader.
vi.mock("@/components/interior/InteriorBackdrop", () => ({ InteriorBackdrop: () => null }));

describe("the privacy page", () => {
  it("has one h1 and a labelled section with an h2 for each part of the text", () => {
    render(<PrivacyPage />);

    expect(screen.getByRole("heading", { level: 1, name: privacy.heading })).toBeInTheDocument();
    for (const section of privacy.sections) {
      const region = screen.getByRole("region", { name: section.heading });
      expect(within(region).getByRole("heading", { level: 2 })).toHaveTextContent(section.heading);
      for (const paragraph of section.paragraphs) {
        expect(within(region).getByText(paragraph)).toBeInTheDocument();
      }
    }
  });

  it("points requests to the contact page with a real link", () => {
    render(<PrivacyPage />);

    expect(screen.getByRole("link", { name: privacy.requests.linkLabel })).toHaveAttribute(
      "href",
      ROUTES.contact,
    );
  });

  it("shows the date of the last update as a long Turkish date", () => {
    render(<PrivacyPage />);

    const time = screen.getByText(formatLongDate(privacy.updatedAt));
    expect(time.tagName).toBe("TIME");
    expect(time).toHaveAttribute("datetime", privacy.updatedAt);
  });

  it("never offers a walkable room (it is a subpage of no house)", () => {
    useRoomStore.getState().reset();
    render(<PrivacyPage />);

    expect(screen.queryByRole("button", { name: /odayı gez/i })).not.toBeInTheDocument();
  });

  it("has its own title, description and canonical address", () => {
    expect(metadata.title).toBe(privacy.heading);
    expect(metadata.description).toBeTruthy();
    expect(metadata.alternates?.canonical).toBe(ROUTES.privacy);
  });
});
