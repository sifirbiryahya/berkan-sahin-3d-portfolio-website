import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { SITE } from "@/config/site";

import { BrandLockup } from "./BrandLockup";
import { CompassLogo } from "./CompassLogo";

describe("CompassLogo", () => {
  it("is decorative by default", () => {
    const { container } = render(<CompassLogo />);

    expect(container.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });

  it("becomes a named image when given a title", () => {
    render(<CompassLogo title="Pusula" />);

    expect(screen.getByRole("img", { name: "Pusula" })).toBeInTheDocument();
  });

  it("draws only with currentColor so the parent decides the colour", () => {
    const { container } = render(<CompassLogo />);
    const painted = Array.from(container.querySelectorAll("[fill], [stroke]"))
      .flatMap((node) => [node.getAttribute("fill"), node.getAttribute("stroke")])
      .filter((value): value is string => value !== null && value !== "none");

    expect(painted.length).toBeGreaterThan(0);
    expect(new Set(painted)).toEqual(new Set(["currentColor"]));
  });
});

describe("BrandLockup", () => {
  it("shows the site name and tagline from config", () => {
    render(<BrandLockup />);

    expect(screen.getByText(SITE.name)).toBeInTheDocument();
    expect(screen.getByText(SITE.tagline)).toBeInTheDocument();
  });

  it("can hide the tagline", () => {
    render(<BrandLockup showTagline={false} />);

    expect(screen.queryByText(SITE.tagline)).not.toBeInTheDocument();
  });
});
