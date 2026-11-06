import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { LoadingOverlay } from "./LoadingOverlay";

describe("LoadingOverlay", () => {
  it("is an announcement region while loading", () => {
    render(<LoadingOverlay visible />);
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("Meydan yükleniyor");
    expect(status.className).toContain("opacity-100");
  });

  it("fades out instead of vanishing, and leaves the accessibility tree and the announcements", () => {
    const { container } = render(<LoadingOverlay visible={false} />);

    expect(screen.queryByRole("status")).toBeNull();
    const overlay = container.firstElementChild as HTMLElement;
    expect(overlay).toHaveAttribute("aria-hidden", "true");
    expect(overlay).not.toHaveAttribute("aria-live");
    expect(overlay.className).toContain("opacity-0");
    expect(overlay.className).toContain("invisible");
    expect(overlay.className).toContain("pointer-events-none");
    expect(overlay.className).toContain("transition-[opacity,visibility]");
  });
});
