import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { Badge } from "./Badge";
import { GlassPanel } from "./GlassPanel";
import { House } from "./icons";
import { IconButton } from "./IconButton";

describe("IconButton", () => {
  it("is named by its label and hides the decorative icon", () => {
    render(<IconButton label="Ana Sayfa" icon={House} />);

    const button = screen.getByRole("button", { name: "Ana Sayfa" });
    expect(button.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  });

  it("reflects the pressed state", () => {
    render(<IconButton label="Ana Sayfa" icon={House} pressed />);

    expect(screen.getByRole("button", { name: "Ana Sayfa" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("works with the keyboard and respects disabled", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(
      <>
        <IconButton label="Aç" icon={House} onClick={onClick} />
        <IconButton label="Kapalı" icon={House} onClick={onClick} disabled />
      </>,
    );

    await user.tab();
    await user.keyboard("{Enter}");
    await user.click(screen.getByRole("button", { name: "Kapalı" }));

    expect(onClick).toHaveBeenCalledTimes(1);
  });
});

describe("Badge", () => {
  it("renders its text with the chosen variant", () => {
    render(<Badge variant="accent">Yayında</Badge>);

    expect(screen.getByText("Yayında")).toHaveClass("bg-accent");
  });
});

describe("GlassPanel", () => {
  it("renders the requested element with the glass surface", () => {
    render(
      <GlassPanel as="section" aria-label="Panel">
        İçerik
      </GlassPanel>,
    );

    const panel = screen.getByRole("region", { name: "Panel" });
    expect(panel.tagName).toBe("SECTION");
    expect(panel).toHaveClass("glass-surface");
  });
});
