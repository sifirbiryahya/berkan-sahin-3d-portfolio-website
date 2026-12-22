import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MODEL_STALL } from "@/config/models";

import { loadModels } from "./loadModels";

/** The downloads under way: the test decides when each one arrives, moves or fails. */
interface Download {
  url: string;
  arrive: () => void;
  fail: () => void;
  move: () => void;
}
const downloads = vi.hoisted(() => [] as unknown[]) as Download[];

vi.mock("three/addons/loaders/GLTFLoader.js", () => ({
  GLTFLoader: class {
    loadAsync(url: string, onProgress: () => void) {
      return new Promise((resolve, reject) => {
        downloads.push({
          url,
          arrive: () => resolve({ scene: box() }),
          fail: () => reject(new Error("404")),
          move: onProgress,
        });
      });
    }
  },
}));

function box(): Group {
  const scene = new Group();
  scene.add(new Mesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial()));
  return scene;
}

const STALL_MS = MODEL_STALL.checkEveryMs * MODEL_STALL.checks;
const IDS = ["bench", "barrel"] as const;

const downloadOf = (id: string) => {
  const found = downloads.find(({ url }) => url.includes(id));
  if (!found) throw new Error(`${id} was not asked for`);
  return found;
};

describe("loadModels when a download hangs", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    downloads.length = 0;
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  /** Starts the load and tells whether it is over. */
  function start() {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const progress: number[] = [];
    const state = { over: false };
    const load = loadModels(IDS, (fraction) => progress.push(fraction)).then((set) => {
      state.over = true;
      return set;
    });
    return { load, state, warn, progress };
  }

  it("ends with what it has once nothing arrives any more, and names what is missing", async () => {
    const { load, state, warn, progress } = start();
    downloadOf("bench").arrive();
    await vi.advanceTimersByTimeAsync(STALL_MS - 1);
    expect(state.over).toBe(false);

    await vi.advanceTimersByTimeAsync(MODEL_STALL.checkEveryMs);
    const set = await load;
    expect(set.has("bench")).toBe(true);
    expect(set.has("barrel")).toBe(false);
    expect(String(warn.mock.calls[0]?.[0])).toContain("(barrel)");
    expect(progress.at(-1)).toBe(1);
  });

  it("waits for a slow download that still moves", async () => {
    const { load, state, warn } = start();
    downloadOf("bench").arrive();
    // Longer than the limit in all, but never quiet for as many checks in a row.
    for (let part = 0; part < 3; part += 1) {
      await vi.advanceTimersByTimeAsync(STALL_MS - MODEL_STALL.checkEveryMs);
      downloadOf("barrel").move();
    }
    expect(state.over).toBe(false);

    downloadOf("barrel").arrive();
    const set = await load;
    expect(set.has("barrel")).toBe(true);
    expect(warn).not.toHaveBeenCalled();
  });

  it("does not let a file that arrives too late into the set", async () => {
    const { load, progress } = start();
    await vi.advanceTimersByTimeAsync(STALL_MS);
    const set = await load;
    const reports = progress.length;

    downloadOf("bench").arrive();
    await vi.advanceTimersByTimeAsync(0);
    expect(set.has("bench")).toBe(false);
    expect(progress).toHaveLength(reports);
  });

  it("stops checking when everything has arrived or failed", async () => {
    const { load } = start();
    downloadOf("bench").arrive();
    downloadOf("barrel").fail();
    await load;
    expect(vi.getTimerCount()).toBe(0);
  });
});
