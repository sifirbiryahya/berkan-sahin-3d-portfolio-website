import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { PAGE_CONTENT_ID } from "@/config/site";

import { LoadingOverlay } from "./LoadingOverlay";
import { holdPageInert } from "./pageInert";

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

describe("LoadingOverlay: the page behind it", () => {
  let page: HTMLElement;

  beforeEach(() => {
    page = document.createElement("div");
    page.id = PAGE_CONTENT_ID;
    page.innerHTML = '<a href="#icerik">İçeriğe geç</a><a href="/cv">CV</a>';
    document.body.append(page);
  });

  afterEach(() => {
    page.remove();
  });

  it("is inert while the scene loads and free again when the overlay goes away", () => {
    const { rerender } = render(<LoadingOverlay visible />);
    expect(page.inert).toBe(true);

    rerender(<LoadingOverlay visible={false} />);
    expect(page.inert).toBe(false);
  });

  it("is free again when the overlay is unmounted while it still shows", () => {
    const { unmount } = render(<LoadingOverlay visible />);
    expect(page.inert).toBe(true);

    unmount();
    expect(page.inert).toBe(false);
  });

  it("stays inert for the door light that is still running when the loading screen goes", () => {
    holdPageInert("transition", true);
    try {
      const { rerender } = render(<LoadingOverlay visible />);
      rerender(<LoadingOverlay visible={false} />);
      expect(page.inert).toBe(true);
    } finally {
      holdPageInert("transition", false);
    }
    expect(page.inert).toBe(false);
  });
});
