import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { GYM_STATIONS } from "@/config/gym";
import { SQUARE_REGION_TEXT } from "@/config/settings";
import { useSceneStore } from "@/store/scene";

import { SquareRegion } from "./SquareRegion";

afterEach(() => useSceneStore.getState().reset());

describe("SquareRegion", () => {
  it("describes the 3D square by default", () => {
    render(<SquareRegion />);
    expect(screen.getByRole("region", { name: "Meydan" })).toHaveTextContent(
      SQUARE_REGION_TEXT.body,
    );
  });

  it("describes the gym as it is: the machine hall and all sixteen stations", () => {
    expect(GYM_STATIONS).toHaveLength(16);
    expect(SQUARE_REGION_TEXT.body).toContain("on altı istasyonda");
    expect(SQUARE_REGION_TEXT.body).toContain("makine salonunda");
    expect(SQUARE_REGION_TEXT.body).not.toContain("paralel bar");
  });

  it("does not talk about 3D in simple mode, without WebGL2 or after a failed load", () => {
    render(<SquareRegion />);
    const region = screen.getByRole("region", { name: "Meydan" });

    act(() => useSceneStore.getState().setSimple("setting"));
    expect(region).toHaveTextContent(SQUARE_REGION_TEXT.bodySimple);
    expect(region.textContent).not.toMatch(/3D/);

    act(() => useSceneStore.getState().setSimple("unsupported"));
    expect(region.textContent).not.toMatch(/3D/);

    act(() => useSceneStore.getState().reset());
    act(() => useSceneStore.getState().setStatus("failed"));
    expect(region.textContent).not.toMatch(/3D/);
  });
});
