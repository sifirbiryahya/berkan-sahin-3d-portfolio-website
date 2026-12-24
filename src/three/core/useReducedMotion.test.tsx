import { act, cleanup, renderHook } from "@testing-library/react";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { REDUCED_MOTION_QUERY } from "@/config/scene";
import { useSceneStore } from "@/store/scene";
import { resetSettingsStoreForTests, useSettingsStore } from "@/store/settings";

import { usePostProcessingEnabled } from "../world/usePostProcessingEnabled";
import { useReducedMotion } from "./useReducedMotion";

/** Pretends the operating system asks for less motion (or not); data saving is never asked for. */
function mockOs(reduce: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: reduce && query === REDUCED_MOTION_QUERY,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}

beforeEach(() => {
  resetSettingsStoreForTests();
  window.localStorage.clear();
  useSceneStore.getState().reset();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  resetSettingsStoreForTests();
  window.localStorage.clear();
  useSceneStore.getState().reset();
});

describe("useReducedMotion (the one source of the 3D layer)", () => {
  it("is off when neither the system nor the setting asks for less", () => {
    mockOs(false);
    expect(renderHook(() => useReducedMotion()).result.current).toBe(false);
  });

  it("follows the operating system", () => {
    mockOs(true);
    expect(renderHook(() => useReducedMotion()).result.current).toBe(true);
  });

  it("follows the Hareketi azalt setting live", () => {
    mockOs(false);
    const { result } = renderHook(() => useReducedMotion());
    act(() => useSettingsStore.getState().setMotion("reduce"));
    expect(result.current).toBe(true);
    act(() => useSettingsStore.getState().setMotion("system"));
    expect(result.current).toBe(false);
  });
});

describe("usePostProcessingEnabled", () => {
  it("runs the composer on high, and stops when the setting asks for less motion", () => {
    mockOs(false);
    const { result } = renderHook(() => usePostProcessingEnabled("high"));
    expect(result.current).toBe(true);
    act(() => useSettingsStore.getState().setMotion("reduce"));
    expect(result.current).toBe(false);
  });

  it("stops for the operating system's request too, and never runs below high", () => {
    mockOs(true);
    expect(renderHook(() => usePostProcessingEnabled("high")).result.current).toBe(false);
    mockOs(false);
    expect(renderHook(() => usePostProcessingEnabled("medium")).result.current).toBe(false);
  });
});

describe("the media query has one reader", () => {
  const ROOT = path.join(process.cwd(), "src", "three");
  /** It reads some 500 files: on a busy disk the first read alone takes longer than the default 5 s. */
  const READ_TIMEOUT_MS = 30_000;

  function sourceFiles(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
      const full = path.join(dir, name);
      if (statSync(full).isDirectory()) return sourceFiles(full);
      return /\.tsx?$/.test(name) && !/\.test\./.test(name) ? [full] : [];
    });
  }

  it(
    "nothing in src/three reads prefers-reduced-motion on its own",
    () => {
      const readers = sourceFiles(ROOT).filter((file) => {
        const text = readFileSync(file, "utf8");
        return text.includes("REDUCED_MOTION_QUERY") || text.includes("prefers-reduced-motion:");
      });
      expect(readers.map((file) => path.relative(ROOT, file))).toEqual([]);
    },
    READ_TIMEOUT_MS,
  );
});
