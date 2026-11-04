import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { SquareMenu } from "./SquareMenu";

describe("SquareMenu", () => {
  it("is a labelled navigation with a real link to each interior page, in menu order", () => {
    render(<SquareMenu />);

    const nav = screen.getByRole("navigation", { name: "Sayfalar" });
    const links = within(nav).getAllByRole("link");
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/hakkimda",
      "/cv",
      "/paylasimlar",
      "/iletisim",
    ]);
    expect(links.map((link) => link.textContent)).toEqual([
      "Hakkımda",
      "CV",
      "Paylaşımlar",
      "İletişim",
    ]);
  });

  it("keeps the icons decorative", () => {
    const { container } = render(<SquareMenu />);

    expect(container.querySelectorAll("svg[aria-hidden='true']")).toHaveLength(4);
  });
});
