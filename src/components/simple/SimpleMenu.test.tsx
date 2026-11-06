import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { HomeMenu } from "@/components/scene/HomeMenu";
import { HOUSES } from "@/config/routes";
import { SIMPLE_TEXT, SQUARE_MENU_ID } from "@/config/settings";
import { MAIN_CONTENT_ID } from "@/config/site";
import { useSceneStore } from "@/store/scene";
import { resetSettingsStoreForTests, useSettingsStore } from "@/store/settings";

import { SimpleMenu } from "./SimpleMenu";

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));

beforeEach(() => {
  window.localStorage.clear();
  resetSettingsStoreForTests();
  useSceneStore.getState().reset();
  useSceneStore.getState().setSimple("setting");
});

afterEach(() => {
  window.localStorage.clear();
  resetSettingsStoreForTests();
  useSceneStore.getState().reset();
});

describe("SimpleMenu", () => {
  it("is a labelled navigation with the id the second skip link targets", () => {
    render(<SimpleMenu />);

    const nav = screen.getByRole("navigation", { name: "Sayfalar" });
    expect(nav).toHaveAttribute("id", SQUARE_MENU_ID);
    expect(nav).toHaveAttribute("tabindex", "-1");
  });

  it("has a plain link for Ana Sayfa and for each of the four pages", () => {
    render(<SimpleMenu />);
    const nav = screen.getByRole("navigation", { name: "Sayfalar" });

    const links = within(nav).getAllByRole("link");
    expect(links).toHaveLength(HOUSES.length + 1);
    expect(within(nav).getByRole("link", { name: /Ana Sayfa/ })).toHaveAttribute("href", "/");
    for (const house of HOUSES) {
      const link = within(nav).getByRole("link", { name: new RegExp(house.label) });
      expect(link).toHaveAttribute("href", house.href);
      // Plain links: no walk label, no click handler that walks.
      expect(link).not.toHaveAttribute("aria-label");
      expect(link).toHaveTextContent(SIMPLE_TEXT.descriptions[house.id]);
    }
  });

  it("marks Ana Sayfa as the current page", () => {
    render(<SimpleMenu />);

    expect(screen.getByRole("link", { name: /Ana Sayfa/ })).toHaveAttribute("aria-current", "page");
  });

  it("explains neutrally why 3D is off, never 'açılamadı'", () => {
    render(<SimpleMenu />);

    expect(screen.getByRole("heading", { name: "Basit mod" })).toBeVisible();
    expect(screen.queryByText(/açılamadı/)).not.toBeInTheDocument();
  });

  it("has a visible '3D'yi aç' button that saves mode 3d and moves the focus to main", async () => {
    const user = userEvent.setup();
    const main = document.createElement("main");
    main.id = MAIN_CONTENT_ID;
    main.tabIndex = -1;
    document.body.append(main);
    try {
      render(<SimpleMenu />);

      await user.click(screen.getByRole("button", { name: "3D'yi aç" }));

      expect(useSettingsStore.getState().mode).toBe("3d");
      expect(main).toHaveFocus();
    } finally {
      main.remove();
    }
  });
});

describe("HomeMenu", () => {
  it("is the bar of the square by default", () => {
    useSceneStore.getState().reset();

    render(<HomeMenu />);

    expect(screen.getByRole("navigation", { name: "Sayfalar" })).toHaveAttribute(
      "id",
      SQUARE_MENU_ID,
    );
    expect(screen.queryByRole("button", { name: "3D'yi aç" })).not.toBeInTheDocument();
  });

  it("is the card list once simple mode is on, and the bar again after a real failure", () => {
    const { rerender } = render(<HomeMenu />);
    expect(screen.getByRole("button", { name: "3D'yi aç" })).toBeInTheDocument();

    useSceneStore.getState().setSimple("unsupported");
    rerender(<HomeMenu />);

    expect(screen.queryByRole("button", { name: "3D'yi aç" })).not.toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Sayfalar" })).toBeInTheDocument();
  });

  it("has exactly one navigation with the menu id in either mode", () => {
    render(<HomeMenu />);

    expect(document.querySelectorAll(`#${SQUARE_MENU_ID}`)).toHaveLength(1);
  });
});
