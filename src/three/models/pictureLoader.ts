import { ImageLoader, Texture } from "three";

/** Loads pictures as textures and can give up on the ones still under way. */
export interface PictureLoader {
  loadAsync(url: string): Promise<Texture>;
  abort(): void;
}

/**
 * three's `TextureLoader` with a way out: it downloads through an `<img>`, which no loading manager
 * cancels, and the browser joins a new `<img>` to a request for the same file that is still open.
 * `abort` takes the source off the pending elements, which closes their requests (and rejects them),
 * so the next load really downloads again.
 */
export function createPictureLoader(images: ImageLoader = new ImageLoader()): PictureLoader {
  const pending = new Set<HTMLImageElement>();
  return {
    loadAsync: (url) =>
      new Promise((resolve, reject) => {
        const element = images.load(
          url,
          (image) => {
            pending.delete(element);
            const texture = new Texture(image);
            texture.needsUpdate = true;
            resolve(texture);
          },
          undefined,
          () => {
            pending.delete(element);
            reject(new Error(`the picture ${url} could not be loaded`));
          },
        );
        pending.add(element);
      }),
    abort: () => {
      for (const element of pending) element.src = "";
      pending.clear();
    },
  };
}
