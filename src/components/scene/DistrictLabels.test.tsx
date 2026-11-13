import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { OPEN_DISTRICTS } from "@/config/districts";
import { districtLinkLabel } from "@/config/interaction";
import { districtLabelPlacement, publishDistrictLabelFrame } from "@/store/labelScreen";
import { useNavigationStore } from "@/store/navigation";
import { useSceneStore } from "@/store/scene";

import { DistrictLabels, clampLabelX } from "./DistrictLabels";

function resetStores() {
  useNavigationStore.getState().reset();
  useSceneStore.getState().reset();
  for (const district of OPEN_DISTRICTS) districtLabelPlacement(district.id).visible = false;
}

beforeEach(resetStores);
afterEach(resetStores);

describe("DistrictLabels (docs/adr/0019)", () => {
  it("shows nothing while the scene does not run", () => {
    render(<DistrictLabels />);
    expect(screen.queryByRole("region", { name: "Bölgelerin girişleri" })).toBeNull();
  });

  it("shows a district's label only while the scene places it, and walks there on a click", () => {
    act(() => useSceneStore.getState().setStatus("ready"));
    render(<DistrictLabels />);
    const [district] = OPEN_DISTRICTS;
    if (!district) throw new Error("no open district");
    // Hidden until placed: found by its data attribute (a hidden element has no accessible name).
    const label = document.querySelector<HTMLButtonElement>(
      `[data-district-label="${district.id}"]`,
    );
    if (!label) throw new Error("no label");
    expect(label).toHaveAttribute("aria-label", districtLinkLabel(district.label));
    expect(label.style.visibility).toBe("hidden");

    act(() => {
      Object.assign(districtLabelPlacement(district.id), { x: 200, y: 100, visible: true });
      publishDistrictLabelFrame();
    });
    expect(label.style.visibility).toBe("visible");
    expect(label.style.transform).toContain("100px");

    fireEvent.click(label);
    expect(useNavigationStore.getState().targetDistrictId).toBe(district.id);
  });
});

describe("clampLabelX", () => {
  it("keeps the whole label on the screen", () => {
    expect(clampLabelX(500, 100, 400, 10)).toBe(340);
    expect(clampLabelX(-20, 100, 400, 10)).toBe(60);
    expect(clampLabelX(200, 100, 400, 10)).toBe(200);
    // Wider than the screen: centred.
    expect(clampLabelX(0, 500, 400, 10)).toBe(200);
  });
});
