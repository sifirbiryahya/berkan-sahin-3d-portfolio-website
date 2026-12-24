import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { ACTIVITY_TEXT } from "@/config/usables";
import { useActivityStore } from "@/store/activity";
import { useSceneStore } from "@/store/scene";

import { ActivityMenu } from "./ActivityControls";
import { DistrictLoading } from "./DistrictLoading";

function resetStores() {
  useActivityStore.getState().reset();
  useSceneStore.getState().reset();
}

beforeEach(resetStores);
afterEach(resetStores);

function setup() {
  render(
    <>
      <DistrictLoading />
      <ActivityMenu />
    </>,
  );
  act(() => {
    useSceneStore.getState().setStatus("ready");
    useActivityStore.getState().setPendingDistricts(["park", "pier"]);
  });
}

const tools = () => screen.queryByRole("button", { name: ACTIVITY_TEXT.menuLabel });
const enter = (district: "park" | "pier" | null) =>
  act(() => useActivityStore.getState().setDistrict(district));

describe("DistrictLoading", () => {
  it("says nothing outside an unbuilt district, in a region that is always there", () => {
    setup();
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("stands in for Aletler until the character's district is built", () => {
    setup();
    enter("park");
    expect(screen.getByRole("status")).toHaveTextContent(ACTIVITY_TEXT.districtLoading);
    expect(screen.getByRole("status")).toHaveTextContent(ACTIVITY_TEXT.districtLoadingHint);
    expect(tools()).toBeNull();

    act(() => useActivityStore.getState().settleDistrict("park"));
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    expect(tools()).not.toBeNull();
    // Opening it was not asked for: the focus is where it was.
    expect(document.body).toHaveFocus();
  });

  it("locks nobody out when the build gives up", () => {
    setup();
    enter("pier");
    expect(tools()).toBeNull();

    act(() => useActivityStore.getState().setPendingDistricts([]));
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    expect(tools()).not.toBeNull();
  });
});
