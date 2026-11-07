import { preload } from "react-dom";

import { TEXTURES } from "@/config/materials";

/**
 * Starts fetching the colour maps of the scene while its chunk downloads. It is called the moment
 * the square decides to run the 3D scene, not from the server HTML: a visitor in simple mode (saved
 * choice, weak device, data saver) never needs these files and must not pay for them (docs/adr/0012).
 * `crossOrigin: "anonymous"` matches three's TextureLoader; without it the browser ignores the
 * preload and downloads every texture twice. (Colour maps only: touch devices skip the normal maps.)
 */
export function preloadSceneTextures(): void {
  for (const texture of Object.values(TEXTURES)) {
    preload(texture.color, { as: "image", crossOrigin: "anonymous" });
  }
}
