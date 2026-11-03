import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Card } from "./Card";

describe("Card", () => {
  it("makes the title the only link when href is given", () => {
    render(
      <Card
        title="Yeni Bir Başlangıç"
        href="/cv"
        date="12 Nisan 2025"
        dateTime="2025-04-12"
        excerpt="Hayat bazen sürprizler sunar."
      />,
    );

    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAccessibleName("Yeni Bir Başlangıç");
    expect(links[0]).toHaveAttribute("href", "/cv");
  });

  it("uses the requested heading level", () => {
    render(<Card title="Başlık" headingLevel={4} />);

    expect(screen.getByRole("heading", { level: 4, name: "Başlık" })).toBeInTheDocument();
  });

  it("is static without href: no link at all", () => {
    render(<Card title="Statik" />);

    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("renders a machine-readable date", () => {
    render(<Card title="Yazı" date="8 Nisan 2025" dateTime="2025-04-08" />);

    expect(screen.getByText("8 Nisan 2025")).toHaveAttribute("datetime", "2025-04-08");
  });

  it("renders the media slot", () => {
    render(<Card title="Yazı" media={<div data-testid="cover" />} />);

    expect(screen.getByTestId("cover")).toBeInTheDocument();
  });
});
