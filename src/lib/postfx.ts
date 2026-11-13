import { POSTFX } from "@/config/postfx";
import { QUALITY, type QualityTier } from "@/config/quality";

export interface PostProcessingInputs {
  tier: QualityTier;
  /** `?fx=off` was in the URL. */
  fxOff: boolean;
  /** prefers-reduced-motion: reduce */
  reducedMotion: boolean;
  /** prefers-reduced-data: reduce */
  reducedData: boolean;
}

/**
 * Should the bloom/vignette composer run? Only on a tier that has it, and never when the visitor
 * switched it off, asked for less motion or asked for less data.
 */
export function shouldRunPostProcessing(inputs: PostProcessingInputs): boolean {
  const { tier, fxOff, reducedMotion, reducedData } = inputs;
  return QUALITY[tier].postprocessing && !fxOff && !reducedMotion && !reducedData;
}

/**
 * GPU memory of the composer's render targets in megabytes for a canvas of `width` x `height` CSS
 * pixels at device pixel ratio `dpr` (the drawing buffer is `width * dpr` by `height * dpr`).
 * An estimate: a half-float colour target, a depth target, the MSAA copies of both (when
 * `multisampling` > 0 the multisampled buffers plus the resolved colour texture) and the bloom
 * mip chain and the ambient occlusion's targets.
 */
export function estimatePostFxMegabytes(
  size: { width: number; height: number; dpr: number },
  multisampling: number = POSTFX.multisampling,
): number {
  const pixels = Math.round(size.width * size.dpr) * Math.round(size.height * size.dpr);
  const { colorBytes, depthBytes, bloomChainShare, aoShare } = POSTFX.memory;
  const samples = Math.max(multisampling, 1);
  const buffers =
    pixels * (colorBytes + depthBytes) * samples + (samples > 1 ? pixels * colorBytes : 0);
  const bloom = pixels * colorBytes * bloomChainShare;
  const occlusion = pixels * colorBytes * aoShare;
  return (buffers + bloom + occlusion) / (1024 * 1024);
}
