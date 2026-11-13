import { useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import { CanvasTexture, SRGBColorSpace, type Texture } from "three";

import { QUALITY, type QualityTier } from "@/config/quality";
import { ROOM_SCREEN } from "@/config/roomScreen";
import type { DocumentProjection } from "@/lib/projection";

import { layoutScreen, screenSize } from "./screenLayout";
import {
  canvasMeasure,
  fontsToLoad,
  imagesToLoad,
  paintScreen,
  readScreenFonts,
} from "./screenPaint";

/**
 * The picture of a room's projection as a texture: the CV laid out (`screenLayout`) with the
 * canvas' own measure, drawn once (`screenPaint`) at the size of the quality tier, and laid out and
 * drawn once more when the site's fonts have loaded (a canvas falls back silently until then, and
 * the lines wrap by the font's widths), and once more when its photo has loaded (a same-origin
 * picture: it does not taint the canvas). Nothing is drawn per frame. The texture is freed when the
 * projection goes away. `aspect` is the picture's shape (`documentAspect` of its screen).
 */
export function useScreenTexture(
  projection: DocumentProjection,
  tier: QualityTier,
  aspect: number,
): Texture {
  const gl = useThree((state) => state.gl);
  // The CV is read from this picture: as wide as the tier asks, as long as the GPU takes it.
  const width = Math.min(ROOM_SCREEN.textureWidth[tier], gl.capabilities.maxTextureSize);
  const anisotropy = Math.min(QUALITY[tier].anisotropy, gl.capabilities.getMaxAnisotropy());

  const picture = useMemo(() => {
    const size = screenSize(width, aspect);
    const canvas = document.createElement("canvas");
    canvas.width = size.width;
    canvas.height = size.height;
    const texture = new CanvasTexture(canvas);
    const images = new Map<string, HTMLImageElement>();
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = anisotropy;
    const draw = () => {
      const context = canvas.getContext("2d");
      if (context === null) return [];
      const fonts = readScreenFonts();
      const ops = layoutScreen(projection, size, canvasMeasure(context, fonts));
      paintScreen(context, ops, fonts, images);
      texture.needsUpdate = true;
      return ops;
    };
    const ops = draw();
    return { texture, ops, draw, images };
  }, [projection, width, anisotropy, aspect]);

  useEffect(() => {
    let alive = true;
    // The first drawing used whatever fonts were ready: if the site's own were not, lay out and
    // draw again once they are (the lines wrap by the font's widths).
    const fonts = fontsToLoad(picture.ops, readScreenFonts());
    if (!fonts.every((font) => document.fonts.check(font))) {
      void Promise.all(fonts.map((font) => document.fonts.load(font)))
        .then(() => {
          if (alive) picture.draw();
        })
        .catch(() => undefined);
    }
    // The photo: drawn again once it has arrived (until then its box shows the placeholder).
    for (const src of imagesToLoad(picture.ops)) {
      if (picture.images.has(src)) continue;
      const image = new Image();
      image.decoding = "async";
      image.onload = () => {
        if (!alive) return;
        picture.images.set(src, image);
        picture.draw();
      };
      // A photo that fails to load keeps its placeholder: the CV reads the same without it.
      image.onerror = () => undefined;
      image.src = src;
    }
    return () => {
      alive = false;
      // Frees the GPU copy; the object stays usable if the effect runs again (StrictMode).
      picture.texture.dispose();
    };
  }, [picture]);

  return picture.texture;
}
