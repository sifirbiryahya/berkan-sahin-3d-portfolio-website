// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SETTINGS_STORAGE, type ModeSetting } from "@/config/settings";
import { resetWebgl2Cache } from "@/lib/webgl";
import { useSceneStore } from "@/store/scene";
import { resetSettingsStoreForTests } from "@/store/settings";

import { currentSceneLife } from "./currentSceneLife";
import { currentSimpleReason, isSimpleModeReason, simpleReasonForMode } from "./simpleDecision";

function saveMode(mode: ModeSetting) {
  window.localStorage.setItem(
    SETTINGS_STORAGE.key,
    JSON.stringify({
      version: SETTINGS_STORAGE.version,
      settings: { quality: "auto", motion: "system", mode, hints: true },
    }),
  );
}

function stubWebGL(available: boolean) {
  resetWebgl2Cache();
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
    (available ? { getExtension: () => null } : null) as never,
  );
}

beforeEach(() => {
  window.localStorage.clear();
  resetSettingsStoreForTests();
  useSceneStore.getState().reset();
  stubWebGL(true);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  resetWebgl2Cache();
  window.localStorage.clear();
  resetSettingsStoreForTests();
  useSceneStore.getState().reset();
});

describe("currentSimpleReason", () => {
  it("is null on a normal device with the default settings", () => {
    expect(currentSimpleReason()).toBeNull();
  });

  it("reads the saved mode before the store was hydrated", () => {
    saveMode("simple");

    expect(currentSimpleReason()).toBe("setting");
  });

  it("treats low memory and the data saver as 'device', and mode 3d as an override", () => {
    vi.stubGlobal("navigator", { deviceMemory: 2 });
    expect(currentSimpleReason()).toBe("device");

    saveMode("3d");
    expect(currentSimpleReason()).toBeNull();

    window.localStorage.clear();
    vi.stubGlobal("navigator", { connection: { saveData: true } });
    expect(currentSimpleReason()).toBe("device");
  });

  it("ignores hints of the wrong type", () => {
    vi.stubGlobal("navigator", { deviceMemory: "1", connection: { saveData: "yes" } });

    expect(currentSimpleReason()).toBeNull();
  });

  it("is 'unsupported' without WebGL2", () => {
    stubWebGL(false);

    expect(currentSimpleReason()).toBe("unsupported");
    expect(simpleReasonForMode("3d")).toBe("unsupported");
  });
});

describe("isSimpleModeReason", () => {
  it("is true for the visitor's mode and the device's, not for a failure or nothing", () => {
    expect(isSimpleModeReason("setting")).toBe(true);
    expect(isSimpleModeReason("device")).toBe(true);
    expect(isSimpleModeReason("unsupported")).toBe(false);
    expect(isSimpleModeReason(null)).toBe(false);
  });
});

describe("currentSceneLife", () => {
  it("is pending for a scene that has not been asked for yet but can run", () => {
    expect(currentSceneLife()).toBe("pending");
  });

  it("is dead before the first visit to the square when simple mode is on (never downloaded)", () => {
    saveMode("simple");

    expect(currentSceneLife()).toBe("dead");
  });

  it("is dead without WebGL2", () => {
    stubWebGL(false);

    expect(currentSceneLife()).toBe("dead");
  });

  it("follows the store once the scene has been asked for", () => {
    useSceneStore.getState().enterSquare();
    useSceneStore.getState().setStatus("ready");

    expect(currentSceneLife()).toBe("ready");
  });
});
