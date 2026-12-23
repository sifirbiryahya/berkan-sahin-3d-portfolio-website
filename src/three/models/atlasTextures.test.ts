import { LinearSRGBColorSpace, SRGBColorSpace, Texture, ImageLoader } from "three";
import { describe, expect, it, vi } from "vitest";

import { QUALITY } from "@/config/quality";

import {
  acquireAtlasTextures,
  cachedAtlasLoads,
  forgetPendingAtlas,
  loadAtlasTextures,
  releaseAtlasTextures,
  type AtlasTextures,
} from "./atlasTextures";
import { createPictureLoader } from "./pictureLoader";

function textures(group: string, tier: "low" | "medium" | "high"): AtlasTextures {
  return {
    group,
    tier,
    color: new Texture(),
    normal: tier === "low" ? null : new Texture(),
    orm: new Texture(),
  };
}

describe("loadAtlasTextures", () => {
  it("sets the colour spaces, the unflipped glTF orientation, mip maps and the tier's anisotropy", async () => {
    const loader = createPictureLoader();
    const loaded: string[] = [];
    vi.spyOn(loader, "loadAsync").mockImplementation((url: string) => {
      loaded.push(url);
      return Promise.resolve(new Texture());
    });

    const medium = await loadAtlasTextures("room-about", "medium", loader);
    expect(loaded.sort()).toEqual([
      "/models/atlas/room-about-color.webp",
      "/models/atlas/room-about-normal.webp",
      "/models/atlas/room-about-orm.webp",
    ]);
    expect(medium.color.colorSpace).toBe(SRGBColorSpace);
    expect(medium.normal?.colorSpace).toBe(LinearSRGBColorSpace);
    expect(medium.orm?.colorSpace).toBe(LinearSRGBColorSpace);
    for (const texture of [medium.color, medium.normal, medium.orm]) {
      expect(texture?.flipY).toBe(false);
      expect(texture?.generateMipmaps).toBe(true);
      expect(texture?.anisotropy).toBe(QUALITY.medium.anisotropy);
    }

    loaded.length = 0;
    const low = await loadAtlasTextures("room-about", "low", loader);
    expect(loaded.sort()).toEqual([
      "/models/atlas/room-about-color.low.webp",
      "/models/atlas/room-about-orm.webp",
    ]);
    expect(low.normal).toBeNull();
  });

  it("loads only the colour picture of a colour-only group (docs/adr/0024)", async () => {
    const loader = createPictureLoader();
    const loaded: string[] = [];
    vi.spyOn(loader, "loadAsync").mockImplementation((url: string) => {
      loaded.push(url);
      return Promise.resolve(new Texture());
    });
    const fair = await loadAtlasTextures("fair", "medium", loader);
    expect(loaded).toEqual(["/models/atlas/fair-color.webp"]);
    expect([fair.normal, fair.orm]).toEqual([null, null]);
  });
});

describe("acquireAtlasTextures", () => {
  it("loads once per group and tier, shares it and frees it after the last release", async () => {
    const loaded = textures("room-about", "medium");
    const load = vi.fn().mockResolvedValue(loaded);
    const dispose = vi.spyOn(loaded.color, "dispose");
    const [first, second] = await Promise.all([
      acquireAtlasTextures("room-about", "medium", load),
      acquireAtlasTextures("room-about", "medium", load),
    ]);
    expect(load).toHaveBeenCalledTimes(1);
    expect(first).toBe(loaded);
    expect(second).toBe(loaded);
    expect(cachedAtlasLoads()).toBe(1);

    releaseAtlasTextures(loaded);
    expect(dispose).not.toHaveBeenCalled();
    releaseAtlasTextures(loaded);
    expect(dispose).toHaveBeenCalledTimes(1);
    expect(cachedAtlasLoads()).toBe(0);
    // A stray extra release does nothing.
    releaseAtlasTextures(loaded);
    expect(dispose).toHaveBeenCalledTimes(1);
  });

  it("keeps a load per tier", async () => {
    const medium = textures("room-about", "medium");
    const low = textures("room-about", "low");
    const load = vi.fn((_group: string, tier: string) =>
      Promise.resolve(tier === "low" ? low : medium),
    );
    await acquireAtlasTextures("room-about", "medium", load);
    await acquireAtlasTextures("room-about", "low", load);
    expect(load).toHaveBeenCalledTimes(2);
    releaseAtlasTextures(medium);
    releaseAtlasTextures(low);
    expect(cachedAtlasLoads()).toBe(0);
  });

  it("resolves to undefined when the pictures fail, and tries again next time", async () => {
    const failing = vi.fn().mockRejectedValue(new Error("offline"));
    await expect(acquireAtlasTextures("room-about", "high", failing)).resolves.toBeUndefined();
    expect(cachedAtlasLoads()).toBe(0);

    const loaded = textures("room-about", "high");
    await expect(
      acquireAtlasTextures("room-about", "high", vi.fn().mockResolvedValue(loaded)),
    ).resolves.toBe(loaded);
    releaseAtlasTextures(loaded);
  });
});

describe("forgetPendingAtlas", () => {
  it("closes the requests once nobody waits for them any more, not before", async () => {
    let closed = 0;
    vi.spyOn(ImageLoader.prototype, "load").mockImplementation(
      (_url, _onLoad, _onProgress, onError) => {
        const element = {} as HTMLImageElement;
        Object.defineProperty(element, "src", {
          set: () => {
            closed += 1;
            onError?.(new Error("closed"));
          },
        });
        return element;
      },
    );
    const waiting = [
      acquireAtlasTextures("room-about", "medium"),
      acquireAtlasTextures("room-about", "medium"),
    ];
    forgetPendingAtlas("room-about", "medium");
    expect(cachedAtlasLoads()).toBe(1);
    expect(closed).toBe(0);
    forgetPendingAtlas("room-about", "medium");
    expect(cachedAtlasLoads()).toBe(0);
    // The colour, the normal map and the orm.
    expect(closed).toBe(3);
    await expect(Promise.all(waiting)).resolves.toEqual([undefined, undefined]);
    vi.restoreAllMocks();
  });

  it("lets the next call download again, and still frees the late pictures", async () => {
    const late = textures("room-about", "medium");
    const dispose = vi.spyOn(late.color, "dispose");
    let arrive: (value: AtlasTextures) => void = () => undefined;
    const hanging = new Promise<AtlasTextures>((resolve) => (arrive = resolve));
    const first = acquireAtlasTextures("room-about", "medium", () => hanging);
    forgetPendingAtlas("room-about", "medium");

    const fresh = textures("room-about", "medium");
    const again = vi.fn().mockResolvedValue(fresh);
    await expect(acquireAtlasTextures("room-about", "medium", again)).resolves.toBe(fresh);
    expect(again).toHaveBeenCalledTimes(1);

    arrive(late);
    await first;
    releaseAtlasTextures(late);
    expect(dispose).toHaveBeenCalledTimes(1);
    expect(cachedAtlasLoads()).toBe(1);
    // Pictures that have arrived are not forgotten: somebody holds them.
    forgetPendingAtlas("room-about", "medium");
    expect(cachedAtlasLoads()).toBe(1);
    releaseAtlasTextures(fresh);
    expect(cachedAtlasLoads()).toBe(0);
  });

  it("tells every caller about each picture that arrives", async () => {
    const loaded = textures("room-about", "medium");
    const seen = [vi.fn(), vi.fn()];
    const load: typeof loadAtlasTextures = async (_group, _tier, _loader, onPicture) => {
      await Promise.resolve();
      onPicture?.();
      return loaded;
    };
    await Promise.all(
      seen.map((watch) => acquireAtlasTextures("room-about", "medium", load, watch)),
    );
    for (const watch of seen) expect(watch).toHaveBeenCalledTimes(1);
    releaseAtlasTextures(loaded);
    releaseAtlasTextures(loaded);
  });
});

describe("loadAtlasTextures when a picture fails", () => {
  it("frees the pictures that did arrive and passes the failure on", async () => {
    const loader = createPictureLoader();
    const arrived: Texture[] = [];
    vi.spyOn(loader, "loadAsync").mockImplementation((url: string) => {
      if (url.includes("-orm")) return Promise.reject(new Error("404"));
      const texture = new Texture();
      vi.spyOn(texture, "dispose");
      arrived.push(texture);
      return Promise.resolve(texture);
    });
    await expect(loadAtlasTextures("room-about", "medium", loader)).rejects.toThrow("404");
    expect(arrived).toHaveLength(2);
    for (const texture of arrived) expect(texture.dispose).toHaveBeenCalledTimes(1);
  });
});
