import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useSceneStore } from "@/store/scene";

import { canShowRoom, sceneView } from "./sceneView";

let webgl2 = true;
vi.mock("@/lib/webgl", () => ({
  canCreateWebGL2: () => webgl2,
  webgl2Supported: () => webgl2,
}));

const closed = { simple: false, roomView: "page", roomHouse: null } as const;
const cvRoom = { simple: false, roomView: "room", roomHouse: "cv" } as const;

describe("sceneView", () => {
  it("shows the square on the square, whatever the room machine says", () => {
    expect(sceneView({ pathname: "/", ...closed })).toBe("square");
    expect(sceneView({ pathname: "/", ...cvRoom })).toBe("square");
  });

  it("shows nothing on an interior page whose room is not open", () => {
    expect(sceneView({ pathname: "/cv", ...closed })).toBe("hidden");
    expect(sceneView({ pathname: "/hakkimda", ...closed })).toBe("hidden");
  });

  it("shows the room on the page of the house whose room is open", () => {
    expect(sceneView({ pathname: "/cv", ...cvRoom })).toBe("room");
  });

  it("does not show a room on another house's page (the page is the truth)", () => {
    expect(sceneView({ pathname: "/hakkimda", ...cvRoom })).toBe("hidden");
    expect(sceneView({ pathname: "/paylasimlar/bir-yazi", ...cvRoom })).toBe("hidden");
  });

  it("needs both a room view and a house", () => {
    expect(sceneView({ pathname: "/cv", simple: false, roomView: "room", roomHouse: null })).toBe(
      "hidden",
    );
    expect(sceneView({ pathname: "/cv", simple: false, roomView: "page", roomHouse: "cv" })).toBe(
      "hidden",
    );
  });

  it("shows nothing anywhere in simple mode", () => {
    expect(sceneView({ pathname: "/", ...closed, simple: true })).toBe("hidden");
    expect(sceneView({ pathname: "/cv", ...cvRoom, simple: true })).toBe("hidden");
  });
});

describe("canShowRoom", () => {
  beforeEach(() => {
    webgl2 = true;
    useSceneStore.getState().reset();
  });
  afterEach(() => useSceneStore.getState().reset());

  it("is true for a house with a room once the scene is up", () => {
    useSceneStore.getState().setStatus("ready");

    expect(canShowRoom("cv")).toBe(true);
  });

  it("is true for every house (each has a room, docs/adr/0015) and false for no house at all", () => {
    useSceneStore.getState().setStatus("ready");

    for (const house of ["about", "cv", "posts", "contact"] as const) {
      expect(canShowRoom(house)).toBe(true);
    }
    expect(canShowRoom(null)).toBe(false);
  });

  it("is false while the scene is not rendering: never loaded, loading, failed, context lost", () => {
    expect(canShowRoom("cv")).toBe(false);
    useSceneStore.getState().setStatus("loading");
    expect(canShowRoom("cv")).toBe(false);
    useSceneStore.getState().setStatus("failed");
    expect(canShowRoom("cv")).toBe(false);
    useSceneStore.getState().setStatus("ready");
    useSceneStore.getState().setContextLost(true);
    expect(canShowRoom("cv")).toBe(false);
  });
});
