import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { InteriorNav } from "./InteriorNav";

const pathnameMock = vi.hoisted(() => vi.fn<() => string>());

vi.mock("next/navigation", () => ({ usePathname: pathnameMock }));

describe("InteriorNav", () => {
  beforeEach(() => {
    pathnameMock.mockReturnValue("/cv");
  });

  it("is a named navigation landmark with the four pages and the way back", () => {
    render(<InteriorNav />);

    const nav = screen.getByRole("navigation", { name: "Sayfalar" });
    expect(nav).toBeInTheDocument();
    for (const name of ["Hakkımda", "CV", "Paylaşımlar", "İletişim", "Meydana Dön"]) {
      expect(screen.getByRole("link", { name })).toBeInTheDocument();
    }
    expect(screen.getAllByRole("link")).toHaveLength(5);
  });

  it("marks only the current page with aria-current", () => {
    render(<InteriorNav />);

    expect(screen.getByRole("link", { name: "CV" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Hakkımda" })).not.toHaveAttribute("aria-current");
    expect(screen.getByRole("link", { name: "Meydana Dön" })).not.toHaveAttribute("aria-current");
  });

  it("keeps a section active on its subpages", () => {
    pathnameMock.mockReturnValue("/paylasimlar/ilk-yazi");
    render(<InteriorNav />);

    expect(screen.getByRole("link", { name: "Paylaşımlar" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("links back to the square", () => {
    render(<InteriorNav />);

    expect(screen.getByRole("link", { name: "Meydana Dön" })).toHaveAttribute("href", "/");
  });
});
