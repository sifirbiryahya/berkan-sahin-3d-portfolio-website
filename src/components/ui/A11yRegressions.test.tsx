import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { SkipLink } from "@/components/a11y/SkipLink";

import { Input } from "./Input";
import { ProgressBar } from "./ProgressBar";
import { Settings } from "./icons";
import { IconButton } from "./IconButton";
import { Tooltip } from "./Tooltip";

describe("caller-supplied aria-describedby", () => {
  it("is kept next to the hint and error ids", () => {
    render(
      <>
        <p id="extra">Ek açıklama</p>
        <Input label="Ad" aria-describedby="extra" hint="İpucu" error="Hata var" />
      </>,
    );

    expect(screen.getByLabelText("Ad")).toHaveAccessibleDescription("Ek açıklama İpucu Hata var");
  });
});

describe("Tooltip with keyboard focus", () => {
  it("stays open when the pointer leaves while the trigger is still focused", async () => {
    const user = userEvent.setup();
    render(
      <Tooltip content="Ayarlar">
        <IconButton label="Ayarları aç" icon={Settings} />
      </Tooltip>,
    );
    const trigger = screen.getByRole("button", { name: "Ayarları aç" });
    await user.tab();

    fireEvent.mouseLeave(trigger.parentElement as HTMLElement);

    expect(screen.getByRole("tooltip")).toBeVisible();
  });
});

describe("ProgressBar with a non-finite value", () => {
  it("falls back to 0 instead of rendering NaN", () => {
    render(<ProgressBar label="Seviye" value={Number.NaN} />);

    expect(screen.getByText("%0")).toBeInTheDocument();
    expect(screen.getByRole("meter", { name: "Seviye" })).toHaveAttribute("value", "0");
  });
});

describe("SkipLink classes", () => {
  it("keeps the focus z-index and outline as separate class tokens", () => {
    render(<SkipLink />);

    const classes = screen.getByRole("link", { name: "İçeriğe geç" }).className.split(/\s+/);
    expect(classes).toContain("focus:z-(--z-skip-link)");
    expect(classes).toContain("focus-visible:outline-2");
  });
});
