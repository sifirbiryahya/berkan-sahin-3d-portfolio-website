import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ProgressBar } from "./ProgressBar";

describe("ProgressBar", () => {
  it("exposes a native meter with name, value and range", () => {
    render(<ProgressBar label="TypeScript" value={85} />);

    const meter = screen.getByRole("meter", { name: "TypeScript" });
    expect(meter).toHaveAttribute("value", "85");
    expect(meter).toHaveAttribute("min", "0");
    expect(meter).toHaveAttribute("max", "100");
  });

  it("shows the level as visible text, not only as bar length", () => {
    render(<ProgressBar label="React" value={80} />);

    expect(screen.getByText("%80")).toBeInTheDocument();
    expect(screen.getByText("React")).toBeInTheDocument();
  });

  it("scales a custom maximum to a percentage", () => {
    const { container } = render(<ProgressBar label="Seviye" value={3} max={4} />);

    expect(screen.getByText("%75")).toBeInTheDocument();
    expect(container.querySelector<HTMLElement>("[style]")?.style.width).toBe("75%");
  });

  it("clamps out-of-range values", () => {
    render(
      <>
        <ProgressBar label="Fazla" value={140} />
        <ProgressBar label="Eksi" value={-5} />
      </>,
    );

    expect(screen.getByText("%100")).toBeInTheDocument();
    expect(screen.getByText("%0")).toBeInTheDocument();
  });
});
