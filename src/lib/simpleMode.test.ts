import { describe, expect, it } from "vitest";

import { SIMPLE_MODE_MAX_DEVICE_MEMORY_GB, type ModeSetting } from "@/config/settings";

import { shouldStartSimple, simpleModeReason, type SimpleModeInput } from "./simpleMode";

const STRONG: SimpleModeInput = { webgl: true, deviceMemory: 8, saveData: false, mode: "auto" };

describe("shouldStartSimple", () => {
  it.each<[string, Partial<SimpleModeInput>, boolean]>([
    ["a normal device in auto mode keeps 3D", {}, false],
    ["no deviceMemory reading (Safari, Firefox) keeps 3D", { deviceMemory: undefined }, false],
    ["no WebGL2 means simple", { webgl: false }, true],
    ["memory at the limit means simple", { deviceMemory: SIMPLE_MODE_MAX_DEVICE_MEMORY_GB }, true],
    ["memory below the limit means simple", { deviceMemory: 0.5 }, true],
    [
      "memory just above the limit keeps 3D",
      { deviceMemory: SIMPLE_MODE_MAX_DEVICE_MEMORY_GB * 2 },
      false,
    ],
    ["the data saver means simple", { saveData: true }, true],
    ["mode simple always wins", { mode: "simple" }, true],
    ["mode 3d overrides a weak device", { mode: "3d", deviceMemory: 1 }, false],
    ["mode 3d overrides the data saver", { mode: "3d", saveData: true }, false],
    ["mode 3d overrides both at once", { mode: "3d", deviceMemory: 1, saveData: true }, false],
    ["mode 3d cannot create WebGL2 out of nothing", { mode: "3d", webgl: false }, true],
    ["mode simple on a strong device", { mode: "simple", deviceMemory: 16 }, true],
  ])("%s", (_name, patch, expected) => {
    expect(shouldStartSimple({ ...STRONG, ...patch })).toBe(expected);
  });
});

describe("simpleModeReason", () => {
  it.each<[string, Partial<SimpleModeInput>, ReturnType<typeof simpleModeReason>]>([
    ["nothing wrong", {}, null],
    ["the visitor chose it", { mode: "simple" }, "setting"],
    [
      "chosen and no WebGL2 either: still their choice",
      { mode: "simple", webgl: false },
      "setting",
    ],
    ["no WebGL2 is a real limitation", { webgl: false }, "unsupported"],
    ["a weak device", { deviceMemory: 1 }, "device"],
    ["the data saver", { saveData: true }, "device"],
    ["3d without WebGL2", { mode: "3d", webgl: false }, "unsupported"],
  ])("%s", (_name, patch, expected) => {
    expect(simpleModeReason({ ...STRONG, ...patch })).toBe(expected);
  });

  it("agrees with shouldStartSimple for every combination", () => {
    const modes: ModeSetting[] = ["auto", "simple", "3d"];
    for (const mode of modes) {
      for (const webgl of [true, false]) {
        for (const deviceMemory of [undefined, 1, 2, 4]) {
          for (const saveData of [true, false]) {
            const input = { webgl, deviceMemory, saveData, mode };
            expect(shouldStartSimple(input)).toBe(simpleModeReason(input) !== null);
          }
        }
      }
    }
  });
});
