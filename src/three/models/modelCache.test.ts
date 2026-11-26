import { afterEach, describe, expect, it, vi } from "vitest";

import {
  cachedModelLoads,
  discardModelSetIfUnheld,
  holdModelSet,
  loadModelSet,
  releaseModelSet,
} from "./modelCache";
import { emptyModelSet, type ModelSet } from "./modelSet";

const loadModelsMock = vi.hoisted(() => vi.fn());
vi.mock("./loadModels", () => ({ loadModels: loadModelsMock }));

afterEach(() => {
  loadModelsMock.mockReset();
});

function stubSet(): ModelSet {
  const set = emptyModelSet();
  vi.spyOn(set, "dispose");
  return set;
}

describe("loadModelSet", () => {
  it("loads once per list of ids, whatever their order, and shares the result", async () => {
    const set = stubSet();
    loadModelsMock.mockResolvedValue(set);
    const first = loadModelSet(["a", "b"]);
    const second = loadModelSet(["b", "a"]);
    expect(second).toBe(first);
    expect(loadModelsMock).toHaveBeenCalledTimes(1);
    await expect(first).resolves.toBe(set);
    // `use()` reads the finished promise at once.
    expect(first).toMatchObject({ status: "fulfilled", value: set });
    holdModelSet(set);
    releaseModelSet(set);
    expect(cachedModelLoads()).toBe(0);
  });

  it("frees the set after the last release only", async () => {
    const set = stubSet();
    loadModelsMock.mockResolvedValue(set);
    await loadModelSet(["x"]);
    holdModelSet(set);
    holdModelSet(set);
    releaseModelSet(set);
    expect(set.dispose).not.toHaveBeenCalled();
    expect(cachedModelLoads()).toBe(1);
    releaseModelSet(set);
    expect(set.dispose).toHaveBeenCalledTimes(1);
    expect(cachedModelLoads()).toBe(0);
  });

  it("loads again after the set was freed", async () => {
    const first = stubSet();
    const second = stubSet();
    loadModelsMock.mockResolvedValueOnce(first).mockResolvedValueOnce(second);
    await loadModelSet(["y"]);
    holdModelSet(first);
    releaseModelSet(first);
    await expect(loadModelSet(["y"])).resolves.toBe(second);
    holdModelSet(second);
    releaseModelSet(second);
  });

  it("loads a tiered (atlas) list once per tier and a plain one once for every tier", async () => {
    const low = stubSet();
    const medium = stubSet();
    loadModelsMock.mockResolvedValueOnce(low).mockResolvedValueOnce(medium);
    // "park-bench" is an atlas model: its files depend on the tier.
    const lowLoad = loadModelSet(["park-bench"], undefined, "low");
    const mediumLoad = loadModelSet(["park-bench"], undefined, "medium");
    expect(mediumLoad).not.toBe(lowLoad);
    expect(loadModelSet(["park-bench"], undefined, "low")).toBe(lowLoad);
    expect(loadModelsMock).toHaveBeenNthCalledWith(1, ["park-bench"], undefined, "low");
    expect(loadModelsMock).toHaveBeenNthCalledWith(2, ["park-bench"], undefined, "medium");
    await Promise.all([lowLoad, mediumLoad]);
    for (const set of [low, medium]) {
      holdModelSet(set);
      releaseModelSet(set);
    }

    // "bench" is a vertex-colour model: the same file on every tier, one load.
    const plain = stubSet();
    loadModelsMock.mockResolvedValueOnce(plain);
    const first = loadModelSet(["bench"], undefined, "low");
    expect(loadModelSet(["bench"], undefined, "high")).toBe(first);
    await first;
    holdModelSet(plain);
    releaseModelSet(plain);
  });
});

describe("releaseModelSet", () => {
  it("ignores a release without a hold: a double release cannot free a set that is held", async () => {
    const set = stubSet();
    loadModelsMock.mockResolvedValue(set);
    await loadModelSet(["held"]);
    holdModelSet(set);
    releaseModelSet(set);
    expect(set.dispose).toHaveBeenCalledTimes(1);
    // The set is gone: a second release finds no hold and does nothing (no second dispose).
    releaseModelSet(set);
    expect(set.dispose).toHaveBeenCalledTimes(1);
  });

  it("does not disturb the hold of a set that was loaded again after it was freed", async () => {
    const first = stubSet();
    const second = stubSet();
    loadModelsMock.mockResolvedValueOnce(first).mockResolvedValueOnce(second);
    await loadModelSet(["again"]);
    holdModelSet(first);
    releaseModelSet(first);
    await loadModelSet(["again"]);
    holdModelSet(second);
    // A late, stray release of the first (already freed) set leaves the second one alone.
    releaseModelSet(first);
    expect(second.dispose).not.toHaveBeenCalled();
    expect(cachedModelLoads()).toBe(1);
    releaseModelSet(second);
    expect(second.dispose).toHaveBeenCalledTimes(1);
  });
});

describe("discardModelSetIfUnheld", () => {
  it("frees a set nobody holds and forgets its load", async () => {
    const set = stubSet();
    loadModelsMock.mockResolvedValue(set);
    await loadModelSet(["unheld"]);
    discardModelSetIfUnheld(set);
    expect(set.dispose).toHaveBeenCalledTimes(1);
    expect(cachedModelLoads()).toBe(0);
  });

  it("leaves a held set to its holder", async () => {
    const set = stubSet();
    loadModelsMock.mockResolvedValue(set);
    await loadModelSet(["held-too"]);
    holdModelSet(set);
    discardModelSetIfUnheld(set);
    expect(set.dispose).not.toHaveBeenCalled();
    expect(cachedModelLoads()).toBe(1);
    releaseModelSet(set);
    expect(set.dispose).toHaveBeenCalledTimes(1);
  });
});
