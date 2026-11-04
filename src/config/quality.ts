/**
 * Graphics quality tiers. Plain data (no three types): `src/three` turns it into renderer and
 * material settings. The tier is chosen once from the device and can step down at runtime
 * (PerformanceMonitor); a settings panel may offer `high` later (stage 6).
 */
export const QUALITY_TIERS = ["low", "medium", "high"] as const;
export type QualityTier = (typeof QUALITY_TIERS)[number];

export interface QualitySettings {
  /** Upper bound of the device pixel ratio. */
  dprMax: number;
  /** Directional-light shadow map edge in pixels; 0 turns shadows off. */
  shadowMapSize: number;
  /** Texture anisotropic filtering samples (capped by the GPU). */
  anisotropy: number;
  /** Normal maps on the stone, roof and rock materials. */
  normalMaps: boolean;
  /** MSAA. Cannot change after the context exists, so it is decided before the canvas mounts. */
  antialias: boolean;
}

export const QUALITY: Record<QualityTier, QualitySettings> = {
  low: { dprMax: 1, shadowMapSize: 0, anisotropy: 1, normalMaps: false, antialias: false },
  medium: { dprMax: 1.5, shadowMapSize: 1024, anisotropy: 4, normalMaps: true, antialias: true },
  high: { dprMax: 2, shadowMapSize: 2048, anisotropy: 8, normalMaps: true, antialias: true },
};

/** Tier used on a normal desktop, and on a coarse-pointer (phone/tablet) device. */
export const DEFAULT_QUALITY: QualityTier = "medium";
export const TOUCH_QUALITY: QualityTier = "low";

/** One step down when the frame rate drops; `low` is the floor. */
export function lowerQuality(tier: QualityTier): QualityTier {
  if (tier === "high") return "medium";
  return "low";
}
