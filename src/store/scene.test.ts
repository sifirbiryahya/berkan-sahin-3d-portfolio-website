import { beforeEach, describe, expect, it } from "vitest";

import { useSceneStore } from "./scene";

beforeEach(() => {
  useSceneStore.getState().reset();
});

describe("scene store", () => {
  it("starts unloaded, not yet on the square, with the default quality", () => {
    expect(useSceneStore.getState()).toMatchObject({
      status: "unloaded",
      progress: 0,
      hasEnteredSquare: false,
      contextLost: false,
      quality: "medium",
    });
  });

  it("enterSquare marks the first visit and starts loading", () => {
    useSceneStore.getState().enterSquare();

    expect(useSceneStore.getState()).toMatchObject({ hasEnteredSquare: true, status: "loading" });
  });

  it("tracks progress, status, context loss and quality", () => {
    const store = useSceneStore.getState();
    store.setProgress(60);
    store.setStatus("ready");
    store.setContextLost(true);
    store.setQuality("low");

    expect(useSceneStore.getState()).toMatchObject({
      progress: 60,
      status: "ready",
      contextLost: true,
      quality: "low",
    });
  });

  it("remembers what the URL asked for and starts with no override", () => {
    expect(useSceneStore.getState()).toMatchObject({ qualityOverride: null, fxOff: false });

    useSceneStore.getState().setOverrides({ quality: "high", fxOff: true });
    expect(useSceneStore.getState()).toMatchObject({ qualityOverride: "high", fxOff: true });

    useSceneStore.getState().reset();
    expect(useSceneStore.getState()).toMatchObject({ qualityOverride: null, fxOff: false });
  });

  it("reset returns to the initial state", () => {
    const store = useSceneStore.getState();
    store.enterSquare();
    store.setProgress(100);
    store.reset();

    expect(useSceneStore.getState().hasEnteredSquare).toBe(false);
    expect(useSceneStore.getState().progress).toBe(0);
  });
});
