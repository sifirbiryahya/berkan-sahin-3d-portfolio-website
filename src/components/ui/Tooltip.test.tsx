import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { TOOLTIP_CLOSE_DELAY_MS, TOOLTIP_HOVER_DELAY_MS } from "@/config/ui";

import { IconButton } from "./IconButton";
import { Settings } from "./icons";
import { Tooltip } from "./Tooltip";

function renderTooltip() {
  return render(
    <Tooltip content="Ayarlar">
      <IconButton label="Ayarları aç" icon={Settings} />
    </Tooltip>,
  );
}

afterEach(() => {
  vi.useRealTimers();
});

describe("Tooltip", () => {
  it("is hidden at first but already describes the trigger", () => {
    renderTooltip();

    const trigger = screen.getByRole("button", { name: "Ayarları aç" });
    expect(screen.getByRole("tooltip", { hidden: true })).not.toBeVisible();
    expect(trigger).toHaveAccessibleDescription("Ayarlar");
  });

  it("opens immediately on keyboard focus and closes on blur", async () => {
    const user = userEvent.setup();
    renderTooltip();

    await user.tab();
    expect(screen.getByRole("tooltip")).toBeVisible();

    await user.tab();
    expect(screen.getByRole("tooltip", { hidden: true })).not.toBeVisible();
  });

  it("closes with Escape and keeps focus on the trigger", async () => {
    const user = userEvent.setup();
    renderTooltip();
    await user.tab();

    await user.keyboard("{Escape}");

    expect(screen.getByRole("tooltip", { hidden: true })).not.toBeVisible();
    expect(screen.getByRole("button", { name: "Ayarları aç" })).toHaveFocus();
  });

  it("opens after the hover delay and closes after the grace period", () => {
    vi.useFakeTimers();
    renderTooltip();
    const trigger = screen.getByRole("button", { name: "Ayarları aç" });

    fireEvent.mouseEnter(trigger.parentElement as HTMLElement);
    expect(screen.getByRole("tooltip", { hidden: true })).not.toBeVisible();
    act(() => {
      vi.advanceTimersByTime(TOOLTIP_HOVER_DELAY_MS);
    });
    expect(screen.getByRole("tooltip")).toBeVisible();

    fireEvent.mouseLeave(trigger.parentElement as HTMLElement);
    act(() => {
      vi.advanceTimersByTime(TOOLTIP_CLOSE_DELAY_MS);
    });
    expect(screen.getByRole("tooltip", { hidden: true })).not.toBeVisible();
  });

  it("stays open while the pointer is still inside the wrapper (trigger and tooltip)", () => {
    vi.useFakeTimers();
    renderTooltip();
    const wrapper = screen.getByRole("button", { name: "Ayarları aç" })
      .parentElement as HTMLElement;
    fireEvent.mouseEnter(wrapper);
    act(() => {
      vi.advanceTimersByTime(TOOLTIP_HOVER_DELAY_MS);
    });

    // Leaving and re-entering within the grace period (crossing the hover bridge) cancels the close.
    fireEvent.mouseLeave(wrapper);
    act(() => {
      vi.advanceTimersByTime(TOOLTIP_CLOSE_DELAY_MS - 1);
    });
    fireEvent.mouseEnter(wrapper);
    act(() => {
      vi.advanceTimersByTime(TOOLTIP_CLOSE_DELAY_MS);
    });

    expect(screen.getByRole("tooltip")).toBeVisible();
  });

  it("keeps an existing aria-describedby on the trigger", () => {
    render(
      <>
        <p id="extra">Ek bilgi</p>
        <Tooltip content="Ayarlar">
          <button type="button" aria-describedby="extra">
            Aç
          </button>
        </Tooltip>
      </>,
    );

    expect(screen.getByRole("button", { name: "Aç" })).toHaveAccessibleDescription(
      "Ek bilgi Ayarlar",
    );
  });
});
