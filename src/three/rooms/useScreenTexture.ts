import { useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import { CanvasTexture, SRGBColorSpace, type Texture } from "three";

import { QUALITY, type QualityTier } from "@/config/quality";
import { ROOM_SCREEN } from "@/config/roomScreen";
import type { ScreenSummary } from "@/lib/screenSummary";

import { layoutScreen, screenSize } from "./screenLayout";
import { fontsToLoad, paintScreen, readScreenFonts } from "./screenPaint";

/**
 * The picture of a room's projection screen as a texture: the summary laid out (`screenLayout`),
 * drawn once on a canvas (`screenPaint`) at the size of the quality tier, and drawn once more when
 * the site's fonts have loaded (a canvas falls back silently until then). Nothing is drawn per
 * frame. The texture is freed when the screen goes away.
 */
export function useScreenTexture(summary: ScreenSummary, tier: QualityTier): Texture {
  const gl = useThree((state) => state.gl);
  const width = ROOM_SCREEN.textureWidth[tier];
  const anisotropy = Math.min(QUALITY[tier].anisotropy, gl.capabilities.getMaxAnisotropy());

  const picture = useMemo(() => {
    const size = screenSize(width);
    const canvas = document.createElement("canvas");
    canvas.width = size.width;
    canvas.height = size.height;
    const ops = layoutScreen(summary, size);
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = anisotropy;
    const draw = () => {
      const context = canvas.getContext("2d");
      if (context === null) return;
      paintScreen(context, ops, readScreenFonts());
      texture.needsUpdate = true;
    };
    draw();
    return { texture, ops, draw };
  }, [summary, width, anisotropy]);

  useEffect(() => {
    let alive = true;
    // The first drawing used whatever fonts were ready: draw again with the site's own.
    const fonts = readScreenFonts();
    void Promise.all(fontsToLoad(picture.ops, fonts).map((font) => document.fonts.load(font)))
      .then(() => {
        if (alive) picture.draw();
      })
      .catch(() => undefined);
    return () => {
      alive = false;
      // Frees the GPU copy; the object stays usable if the effect runs again (StrictMode).
      picture.texture.dispose();
    };
  }, [picture]);

  return picture.texture;
}
