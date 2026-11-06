import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { SKIP_LINKS, SQUARE_MENU_ID } from "@/config/settings";
import { MAIN_CONTENT_ID } from "@/config/site";

import { MenuSkipLink, SkipLink } from "./SkipLink";

describe("SkipLink", () => {
  it("renders a Turkish link that targets the main landmark", () => {
    render(<SkipLink />);

    const link = screen.getByRole("link", { name: "İçeriğe geç" });
    expect(link).toHaveAttribute("href", `#${MAIN_CONTENT_ID}`);
  });

  it("is the first element reached with the keyboard", async () => {
    const user = userEvent.setup();
    render(
      <>
        <SkipLink />
        <button type="button">Sonraki</button>
      </>,
    );

    await user.tab();

    expect(screen.getByRole("link", { name: "İçeriğe geç" })).toHaveFocus();
  });
});

describe("MenuSkipLink", () => {
  it("is the second skip link, in Turkish, and targets the menu of the square", async () => {
    const user = userEvent.setup();
    render(
      <>
        <SkipLink />
        <MenuSkipLink />
        <button type="button">Sonraki</button>
      </>,
    );

    const link = screen.getByRole("link", { name: SKIP_LINKS.toMenu });
    expect(link).toHaveAttribute("href", `#${SQUARE_MENU_ID}`);
    expect(SKIP_LINKS.toMenu).toBe("3D meydanı atla → menüye geç");

    await user.tab();
    await user.tab();

    expect(link).toHaveFocus();
  });

  it("is hidden until focused (sr-only) like the first skip link", () => {
    render(<MenuSkipLink />);

    const link = screen.getByRole("link", { name: SKIP_LINKS.toMenu });
    expect(link).toHaveClass("sr-only");
    expect(link.className).toContain("focus:not-sr-only");
  });

  it("jumps to the focusable menu when followed", async () => {
    const user = userEvent.setup();
    render(
      <>
        <MenuSkipLink />
        <nav id={SQUARE_MENU_ID} tabIndex={-1} aria-label="Sayfalar" />
      </>,
    );

    await user.tab();
    await user.keyboard("{Enter}");

    expect(window.location.hash).toBe(`#${SQUARE_MENU_ID}`);
    window.location.hash = "";
  });
});
