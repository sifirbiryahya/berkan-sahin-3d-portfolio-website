import { BoxGeometry, Group, Mesh, MeshStandardMaterial, type LoadingManager } from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MODEL_MANIFEST, MODEL_STALL } from "@/config/models";

import { loadModels } from "./loadModels";

/** The downloads under way: the test decides when each one arrives, moves or fails. */
interface Download {
  url: string;
  arrive: () => void;
  fail: () => void;
  move: () => void;
}
const downloads = vi.hoisted(() => [] as unknown[]) as Download[];
/** The loading manager of each load. */
const managers = vi.hoisted(() => [] as unknown[]) as LoadingManager[];

vi.mock("three/addons/loaders/GLTFLoader.js", () => ({
  GLTFLoader: class {
    constructor(manager: LoadingManager) {
      managers.push(manager);
    }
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
/** A model drawn with an atlas picture (docs/adr/0022). */
const TEXTURED = MODEL_MANIFEST.find((model) => model.atlas);

/** The atlas pictures' loads under way: the test decides when they arrive. */
const pictures = vi.hoisted(() => ({
  arrive: [] as ((value: unknown) => void)[],
  released: [] as unknown[],
  forgotten: [] as string[],
}));
vi.mock("./atlasTextures", () => ({
  acquireAtlasTextures: () => new Promise((resolve) => pictures.arrive.push(resolve)),
  releaseAtlasTextures: (textures: unknown) => pictures.released.push(textures),
  forgetPendingAtlas: (group: string) => pictures.forgotten.push(group),
}));

const downloadOf = (id: string) => {
  const found = downloads.find(({ url }) => url.includes(id));
  if (!found) throw new Error(`${id} was not asked for`);
  return found;
};

describe("loadModels when a download hangs", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    downloads.length = 0;
    pictures.arrive.length = 0;
    pictures.released.length = 0;
    pictures.forgotten.length = 0;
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

  it("cancels what hangs, so the next load asks again", async () => {
    const { load } = start();
    const manager = managers.at(-1);
    if (!manager) throw new Error("no loading manager");
    const cancel = vi.spyOn(manager, "abort");
    await vi.advanceTimersByTimeAsync(STALL_MS);
    await load;
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it("frees atlas pictures that arrive after the load was given up", async () => {
    if (!TEXTURED?.atlas) throw new Error("no textured model in the manifest");
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const load = loadModels([TEXTURED.id]);
    downloadOf(TEXTURED.id).arrive();
    await vi.advanceTimersByTimeAsync(STALL_MS);
    const set = await load;
    expect(set.has(TEXTURED.id)).toBe(false);
    expect(pictures.forgotten).toContain(TEXTURED.atlas.group);
    expect(pictures.released).toEqual([]);

    const late = { group: TEXTURED.atlas.group };
    pictures.arrive.at(-1)?.(late);
    await vi.advanceTimersByTimeAsync(0);
    expect(pictures.released).toEqual([late]);
  });

  it("stops checking when everything has arrived or failed", async () => {
    const { load } = start();
    downloadOf("bench").arrive();
    downloadOf("barrel").fail();
    await load;
    expect(vi.getTimerCount()).toBe(0);
  });
});
