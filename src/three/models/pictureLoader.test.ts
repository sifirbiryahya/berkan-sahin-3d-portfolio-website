import { ImageLoader } from "three";
import { describe, expect, it, vi } from "vitest";

import { createPictureLoader } from "./pictureLoader";

/** Pictures under way: each `load` hands its element and its callbacks to the test. */
function harness() {
  const images = new ImageLoader();
  const started: { element: HTMLImageElement; finish: () => void; fail: () => void }[] = [];
  vi.spyOn(images, "load").mockImplementation((url, onLoad, _onProgress, onError) => {
    const element = { src: url } as HTMLImageElement;
    started.push({
      element,
      finish: () => onLoad?.(element),
      fail: () => onError?.(new Error("closed")),
    });
    return element;
  });
  return { loader: createPictureLoader(images), started };
}

describe("createPictureLoader", () => {
  it("resolves to a texture of the picture, ready for upload", async () => {
    const { loader, started } = harness();
    const load = loader.loadAsync("/a.webp");
    started[0]?.finish();
    const texture = await load;
    expect(texture.image).toBe(started[0]?.element);
    expect(texture.version).toBeGreaterThan(0);
  });

  it("closes only the requests still under way, which then reject", async () => {
    const { loader, started } = harness();
    const [arrived, stuck] = [loader.loadAsync("/a.webp"), loader.loadAsync("/b.webp")];
    started[0]?.finish();
    await arrived;
    loader.abort();
    expect(started[0]?.element.src).toBe("/a.webp");
    expect(started[1]?.element.src).toBe("");
    started[1]?.fail();
    await expect(stuck).rejects.toThrow("/b.webp");
  });
});
