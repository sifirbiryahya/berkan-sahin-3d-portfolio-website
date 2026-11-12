import { useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import { CanvasTexture, SRGBColorSpace, type Texture } from "three";

import { QUALITY, type QualityTier } from "@/config/quality";
import { ROOM_SCREEN } from "@/config/roomScreen";
import type { DocumentProjection } from "@/lib/projection";

import { layoutScreen, screenSize } from "./screenLayout";
import { canvasMeasure, fontsToLoad, paintScreen, readScreenFonts } from "./screenPaint";

/**
 * The picture of a room's projection as a texture: the CV laid out (`screenLayout`) with the
 * canvas' own measure, drawn once (`screenPaint`) at the size of the quality tier, and laid out and
 * drawn once more when the site's fonts have loaded (a canvas falls back silently until then, and
 * the lines wrap by the font's widths). Nothing is drawn per frame. The texture is freed when the
 * projection goes away.
 */
export function useScreenTexture(projection: DocumentProjection, tier: QualityTier): Texture {
  const gl = useThree((state) => state.gl);
  // The CV is read from this picture: as wide as the tier asks, as long as the GPU takes it.
  const width = Math.min(ROOM_SCREEN.textureWidth[tier], gl.capabilities.maxTextureSize);
  const anisotropy = Math.min(QUALITY[tier].anisotropy, gl.capabilities.getMaxAnisotropy());

  const picture = useMemo(() => {
    const size = screenSize(width);
    const canvas = document.createElement("canvas");
    canvas.width = size.width;
    canvas.height = size.height;
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = anisotropy;
    const draw = () => {
      const context = canvas.getContext("2d");
      if (context === null) return [];
      const fonts = readScreenFonts();
      const ops = layoutScreen(projection, size, canvasMeasure(context, fonts));
      paintScreen(context, ops, fonts);
      texture.needsUpdate = true;
      return ops;
    };
    const ops = draw();
    return { texture, ops, draw };
  }, [projection, width, anisotropy]);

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
    return () => {
      alive = false;
      // Frees the GPU copy; the object stays usable if the effect runs again (StrictMode).
      picture.texture.dispose();
    };
  }, [picture]);

  return picture.texture;
}
