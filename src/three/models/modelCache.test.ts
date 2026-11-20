import { afterEach, describe, expect, it, vi } from "vitest";

import { cachedModelLoads, holdModelSet, loadModelSet, releaseModelSet } from "./modelCache";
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
});
