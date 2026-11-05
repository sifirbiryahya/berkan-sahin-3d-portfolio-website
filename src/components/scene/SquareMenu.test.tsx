import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useInteractionStore } from "@/store/interaction";
import { useNavigationStore } from "@/store/navigation";
import { useSceneStore } from "@/store/scene";

import { SquareMenu } from "./SquareMenu";

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));

function resetStores() {
  useNavigationStore.getState().reset();
  useInteractionStore.getState().reset();
  useSceneStore.getState().reset();
}

beforeEach(resetStores);
afterEach(resetStores);

function bar() {
  render(<SquareMenu />);
  return within(screen.getByRole("navigation", { name: "Sayfalar" }));
}

describe("SquareMenu", () => {
  it("is a labelled navigation with a real link to the square and to each house, in menu order", () => {
    const links = bar().getAllByRole("link");

    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/",
      "/hakkimda",
      "/cv",
      "/paylasimlar",
      "/iletisim",
    ]);
    expect(links.map((link) => link.textContent)).toEqual([
      "Ana Sayfa",
      "Hakkımda",
      "CV",
      "Paylaşımlar",
      "İletişim",
    ]);
  });

  it("names every link in full, starting with its visible text, while the scene runs", () => {
    act(() => useSceneStore.getState().setStatus("ready"));
    const links = bar().getAllByRole("link");

    for (const link of links) {
      const visible = link.textContent ?? "";
      expect(link.getAttribute("aria-label")?.startsWith(visible)).toBe(true);
      expect(link.getAttribute("aria-label")?.length).toBeGreaterThan(visible.length);
    }
  });

  it("is named by its visible text alone when the scene does not run (a plain link then)", () => {
    const links = bar().getAllByRole("link");

    for (const link of links) expect(link).not.toHaveAttribute("aria-label");
    expect(screen.getByRole("link", { name: "CV" })).toBeInTheDocument();
  });

  it("marks the square as the current page and keeps the icons decorative", () => {
    const { container } = render(<SquareMenu />);

    expect(screen.getByRole("link", { name: /^Ana Sayfa/ })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("link", { name: /^CV/ })).not.toHaveAttribute("aria-current");
    expect(container.querySelectorAll("svg[aria-hidden='true']")).toHaveLength(5);
  });

  it("walks the character to the house on a plain click while the scene is running", () => {
    act(() => useSceneStore.getState().setStatus("ready"));
    bar();

    const notPrevented = fireEvent.click(screen.getByRole("link", { name: /^CV/ }));

    expect(notPrevented).toBe(false);
    expect(useNavigationStore.getState()).toMatchObject({
      phase: "moving",
      targetHouseId: "cv",
      destination: "house",
    });
    expect(useInteractionStore.getState().hintDismissed).toBe(true);
  });

  it("walks to the middle of the square for Ana Sayfa", () => {
    act(() => useSceneStore.getState().setStatus("ready"));
    bar();

    fireEvent.click(screen.getByRole("link", { name: /^Ana Sayfa/ }));

    expect(useNavigationStore.getState()).toMatchObject({ phase: "moving", destination: "home" });
  });

  it("stays a plain link with a modifier key held (open in a new tab)", () => {
    act(() => useSceneStore.getState().setStatus("ready"));
    bar();

    const link = screen.getByRole("link", { name: /^CV/ });
    // jsdom cannot navigate: swallow the browser default so the test log stays clean.
    link.addEventListener("click", (event) => event.preventDefault());
    fireEvent.click(link, { ctrlKey: true });

    expect(useNavigationStore.getState().phase).toBe("idle");
  });

  it("lights up the house on hover and on focus, and clears only its own light", () => {
    bar();
    const cv = screen.getByRole("link", { name: /^CV/ });
    const about = screen.getByRole("link", { name: /^Hakkımda/ });

    fireEvent.pointerEnter(cv);
    expect(useInteractionStore.getState().hoveredHouseId).toBe("cv");
    expect(cv).toHaveAttribute("data-highlighted", "true");

    // The pointer moved on to another house before the first one reported "leave".
    fireEvent.pointerEnter(about);
    fireEvent.pointerLeave(cv);
    expect(useInteractionStore.getState().hoveredHouseId).toBe("about");

    fireEvent.pointerLeave(about);
    fireEvent.focus(cv);
    expect(useInteractionStore.getState().focusedHouseId).toBe("cv");
    expect(cv).toHaveAttribute("data-highlighted", "true");
    fireEvent.blur(cv);
    expect(useInteractionStore.getState().focusedHouseId).toBeNull();
    expect(cv).toHaveAttribute("data-highlighted", "false");
  });

  it("does not light anything up for Ana Sayfa", () => {
    bar();
    fireEvent.pointerEnter(screen.getByRole("link", { name: /^Ana Sayfa/ }));
    fireEvent.focus(screen.getByRole("link", { name: /^Ana Sayfa/ }));

    expect(useInteractionStore.getState()).toMatchObject({
      hoveredHouseId: null,
      focusedHouseId: null,
    });
  });
});
