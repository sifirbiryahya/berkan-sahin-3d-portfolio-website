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

  describe("simple mode", () => {
    it("keeps a running scene (retained) when simple mode is switched on, and resumes it", () => {
      const store = useSceneStore.getState();
      store.enterSquare();
      store.setStatus("ready");

      store.setSimple("setting");
      expect(useSceneStore.getState()).toMatchObject({
        status: "unsupported",
        simpleReason: "setting",
        retained: true,
        hasEnteredSquare: true,
      });

      // The same scene comes back as it was: no new load.
      store.leaveSimple();
      expect(useSceneStore.getState()).toMatchObject({
        status: "ready",
        simpleReason: null,
        retained: false,
        hasEnteredSquare: true,
      });
    });

    it("keeps the scene across repeated toggles", () => {
      const store = useSceneStore.getState();
      store.enterSquare();
      store.setStatus("ready");
      for (let round = 0; round < 3; round += 1) {
        store.setSimple("setting");
        store.setSimple("setting");
        store.leaveSimple();
        expect(useSceneStore.getState()).toMatchObject({ status: "ready", hasEnteredSquare: true });
      }
    });

    it("keeps nothing when the session started in simple mode or the scene was still loading", () => {
      const store = useSceneStore.getState();
      store.setSimple("device");
      expect(useSceneStore.getState().retained).toBe(false);
      store.leaveSimple();
      expect(useSceneStore.getState()).toMatchObject({
        status: "unloaded",
        hasEnteredSquare: false,
        simpleReason: null,
      });

      store.enterSquare();
      store.setSimple("setting");
      expect(useSceneStore.getState().retained).toBe(false);
    });
  });

  it("pauses and resumes the scene for a modal", () => {
    expect(useSceneStore.getState().paused).toBe(false);
    useSceneStore.getState().setPaused(true);
    expect(useSceneStore.getState().paused).toBe(true);
    useSceneStore.getState().reset();
    expect(useSceneStore.getState().paused).toBe(false);
  });
});
