import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { buttonStyles } from "./buttonStyles";
import { Input } from "./Input";
import { ParchmentPanel } from "./ParchmentPanel";
import { Select } from "./Select";
import { Textarea } from "./Textarea";

describe("ParchmentPanel", () => {
  it("marks its surface so focus rings turn dark, and keeps the pins decorative", () => {
    const { container } = render(
      <ParchmentPanel as="section" aria-label="Form">
        <p>İçerik</p>
      </ParchmentPanel>,
    );

    const panel = screen.getByRole("region", { name: "Form" });
    expect(panel).toHaveAttribute("data-surface", "parchment");
    expect(panel).toHaveClass("parchment-surface", "text-ink");
    expect(container.querySelectorAll("[aria-hidden='true']")).toHaveLength(2);
  });
});

describe("tone='parchment'", () => {
  it("styles Input, Select and Textarea with ink-on-paper colours", () => {
    render(
      <>
        <Input label="Ad" tone="parchment" />
        <Select label="Konu" tone="parchment">
          <option value="a">A</option>
        </Select>
        <Textarea label="Mesaj" tone="parchment" />
      </>,
    );

    for (const name of ["Ad", "Konu", "Mesaj"]) {
      const control = screen.getByLabelText(name);
      expect(control).toHaveClass("bg-parchment-field", "text-ink", "border-parchment-border");
      expect(control).not.toHaveClass("bg-surface-raised");
    }
  });

  it("keeps the dark style by default", () => {
    render(<Input label="Ad" />);

    expect(screen.getByLabelText("Ad")).toHaveClass("bg-surface-raised", "text-foreground");
  });

  it("colours label, hint and error for paper and still links them to the control", () => {
    render(<Input label="E-posta" tone="parchment" hint="İpucu" error="Hata var" required />);

    const control = screen.getByLabelText(/E-posta/);
    expect(screen.getByText("Hata var").closest("p")).toHaveClass("text-ink-danger");
    expect(screen.getByText("İpucu")).toHaveClass("text-ink-muted");
    expect(control).toHaveAccessibleDescription("İpucu Hata var");
    expect(control).toHaveAttribute("aria-invalid", "true");
  });
});

describe("ink button", () => {
  it("is a dark fill with light text", () => {
    const classes = buttonStyles({ variant: "ink" });

    expect(classes).toContain("bg-background");
    expect(classes).toContain("text-foreground");
  });
});
