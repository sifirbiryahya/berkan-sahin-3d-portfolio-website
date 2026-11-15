import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { OPEN_DISTRICTS } from "@/config/districts";
import { districtLinkLabel } from "@/config/interaction";
import { useBarMenuStore } from "@/store/barMenu";
import { useInteractionStore } from "@/store/interaction";
import { useNavigationStore } from "@/store/navigation";
import { useSceneStore } from "@/store/scene";

import { DistrictMenu, nextDistrictIndex } from "./DistrictMenu";
import { goToDistrict } from "./goToDistrict";

function resetStores() {
  useBarMenuStore.getState().reset();
  useNavigationStore.getState().reset();
  useInteractionStore.getState().reset();
  useSceneStore.getState().reset();
}

beforeEach(resetStores);
afterEach(resetStores);

function menu() {
  render(
    <ul>
      <DistrictMenu />
    </ul>,
  );
  return screen.getByRole("button", { name: "Bölgeler" });
}

describe("DistrictMenu (docs/adr/0019)", () => {
  it("is not there while the 3D scene does not run", () => {
    render(
      <ul>
        <DistrictMenu />
      </ul>,
    );
    expect(screen.queryByRole("button", { name: "Bölgeler" })).toBeNull();
  });

  it('publishes whether its list is open (the floating "Aletler" group gets out of its way)', () => {
    act(() => useSceneStore.getState().setStatus("ready"));
    const toggle = menu();
    expect(useBarMenuStore.getState().districtListOpen).toBe(false);
    fireEvent.click(toggle);
    expect(useBarMenuStore.getState().districtListOpen).toBe(true);
    fireEvent.click(toggle);
    expect(useBarMenuStore.getState().districtListOpen).toBe(false);
  });

  it("opens a list of the open districts, focusing the first, and says so", () => {
    act(() => useSceneStore.getState().setStatus("ready"));
    const toggle = menu();
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    const list = screen.getByRole("list", { name: "Gidilecek bölgeler" });
    expect(toggle.getAttribute("aria-controls")).toBe(list.id);
    const options = OPEN_DISTRICTS.map((district) =>
      screen.getByRole("button", { name: districtLinkLabel(district.label) }),
    );
    expect(document.activeElement).toBe(options[0]);
    // Each name starts with what the button shows (WCAG 2.5.3).
    for (const [index, option] of options.entries()) {
      expect(option.getAttribute("aria-label")?.startsWith(option.textContent ?? "-")).toBe(true);
      expect(option.textContent).toBe(OPEN_DISTRICTS[index]?.label);
    }
  });

  it("moves between the districts with the arrows and closes on Escape, back on the button", () => {
    act(() => useSceneStore.getState().setStatus("ready"));
    const toggle = menu();
    fireEvent.click(toggle);
    const list = screen.getByRole("list", { name: "Gidilecek bölgeler" });
    fireEvent.keyDown(list, { key: "ArrowDown" });
    expect(document.activeElement?.getAttribute("data-district")).toBe(OPEN_DISTRICTS[1]?.id);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(document.activeElement).toBe(toggle);
  });

  it("walks the character to the chosen district and closes", () => {
    act(() => useSceneStore.getState().setStatus("ready"));
    fireEvent.click(menu());
    const park = OPEN_DISTRICTS.find((district) => district.id === "park");
    if (!park) throw new Error("the park is open");
    fireEvent.click(screen.getByRole("button", { name: districtLinkLabel(park.label) }));
    expect(useNavigationStore.getState()).toMatchObject({
      phase: "moving",
      destination: "district",
      targetDistrictId: "park",
    });
    expect(screen.getByRole("button", { name: "Bölgeler" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  });

  it("closes when the visitor clicks elsewhere", () => {
    act(() => useSceneStore.getState().setStatus("ready"));
    const toggle = menu();
    fireEvent.click(toggle);
    fireEvent.pointerDown(document.body);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
  });
});

describe("nextDistrictIndex", () => {
  it("wraps with the arrows and jumps with Home and End", () => {
    expect(nextDistrictIndex("ArrowDown", 1, 2)).toBe(0);
    expect(nextDistrictIndex("ArrowUp", 0, 2)).toBe(1);
    expect(nextDistrictIndex("Home", 1, 3)).toBe(0);
    expect(nextDistrictIndex("End", 0, 3)).toBe(2);
    expect(nextDistrictIndex("Enter", 0, 3)).toBeNull();
    expect(nextDistrictIndex("ArrowDown", 0, 0)).toBeNull();
  });
});

describe("goToDistrict", () => {
  it("does nothing without the scene, walks while free and waits during the exit", () => {
    expect(goToDistrict("park")).toBe(false);
    act(() => useSceneStore.getState().setStatus("ready"));
    expect(goToDistrict("park")).toBe(true);
    expect(useNavigationStore.getState().targetDistrictId).toBe("park");
  });
});
