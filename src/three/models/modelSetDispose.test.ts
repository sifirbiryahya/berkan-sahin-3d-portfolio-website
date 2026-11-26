import { Texture } from "three";
import { describe, expect, it, vi } from "vitest";

import { acquireAtlasTextures, type AtlasTextures } from "./atlasTextures";
import { createModelSet } from "./modelSet";

describe("ModelSet.dispose", () => {
  it("gives the atlas pictures back once: a second call cannot free pictures another set still uses", async () => {
    const loaded: AtlasTextures = {
      group: "dispose-test",
      tier: "medium",
      color: new Texture(),
      normal: new Texture(),
      orm: new Texture(),
    };
    const load = vi.fn().mockResolvedValue(loaded);
    const a = await acquireAtlasTextures("dispose-test", "medium", load);
    const b = await acquireAtlasTextures("dispose-test", "medium", load);
    if (!a || !b) throw new Error("the pictures load");
    const dispose = vi.spyOn(loaded.color, "dispose");

    const first = createModelSet(new Map(), new Map([["dispose-test", a]]));
    const second = createModelSet(new Map(), new Map([["dispose-test", b]]));
    first.dispose();
    first.dispose();
    expect(dispose).not.toHaveBeenCalled();
    second.dispose();
    expect(dispose).toHaveBeenCalledTimes(1);
  });

  it("makes no atlas material for a group nobody asked for (the read-only getter)", () => {
    const set = createModelSet(new Map());
    expect(set.existingAtlasMaterial("anything")).toBeUndefined();
  });
});
