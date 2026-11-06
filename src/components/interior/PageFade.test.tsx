import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("motion/react", async () => await import("motion/react"));

beforeEach(() => {
  vi.resetModules();
});
afterEach(() => {
  vi.resetModules();
});

/**
 * A fresh copy of the module (`hasMounted` is module state, so each test starts from a first load)
 * together with the machine it reads, from the same fresh registry.
 */
async function load() {
  const { PageFade } = await import("./PageFade");
  const { useNavigationStore } = await import("@/store/navigation");
  return { PageFade, store: useNavigationStore };
}

function styleOf(element: HTMLElement): string {
  return element.getAttribute("style") ?? "";
}

describe("PageFade", () => {
  it("does not start transparent on the very first render (the server HTML must be visible)", async () => {
    const { PageFade } = await load();
    render(
      <PageFade>
        <p>sayfa</p>
      </PageFade>,
    );

    expect(styleOf(screen.getByText("sayfa").parentElement as HTMLElement)).not.toContain(
      "opacity: 0",
    );
  });

  it("fades a page in after navigation, when no door sequence is running", async () => {
    const { PageFade } = await load();
    const first = render(
      <PageFade>
        <p>bir</p>
      </PageFade>,
    );
    first.unmount();

    render(
      <PageFade>
        <p>iki</p>
      </PageFade>,
    );

    expect(styleOf(screen.getByText("iki").parentElement as HTMLElement)).toContain("opacity: 0");
  });

  it("does not fade a page in under the door transition's light (that is the transition's job)", async () => {
    const { PageFade, store } = await load();
    render(
      <PageFade>
        <p>bir</p>
      </PageFade>,
    ).unmount();
    const { dispatch } = store.getState();
    dispatch({ type: "NAV_CLICKED", houseId: "cv" });
    dispatch({ type: "ARRIVED" });
    dispatch({ type: "DOOR_OPENED", atMs: 1000, reduced: false });

    render(
      <PageFade>
        <p>iki</p>
      </PageFade>,
    );

    expect(styleOf(screen.getByText("iki").parentElement as HTMLElement)).not.toContain(
      "opacity: 0",
    );
  });
});
