/**
 * Graphics quality tiers. Plain data (no three types): `src/three` turns it into renderer and
 * material settings. The tier is chosen once from the device, steps down at runtime when the frame
 * rate drops and steps up again (never on a touch device) when it stays high (PerformanceMonitor).
 * There is no settings panel: `high` is reached by that automatic step up, or on purpose with the
 * URL override `?quality=low|medium|high` (docs/adr/0011). An override is the visitor's choice, so the
 * automatic step up is off while it is set; the step down stays.
 */
export const QUALITY_TIERS = ["low", "medium", "high"] as const;
export type QualityTier = (typeof QUALITY_TIERS)[number];

/** Name of the URL override: `/?quality=high`. */
export const QUALITY_QUERY_PARAM = "quality";

/** URL switch that turns the post-processing off whatever the tier: `/?fx=off`. Other values are ignored. */
export const FX_QUERY = { param: "fx", off: "off" } as const;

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
  /** Share of the optional vegetation (extra trees, bushes, grass) that is built, 0..1. */
  foliageScale: number;
  /** Clouds in the sky. */
  cloudCount: number;
  /** Bloom and vignette (an extra render pass with its own render targets). */
  postprocessing: boolean;
}

export const QUALITY: Record<QualityTier, QualitySettings> = {
  low: {
    dprMax: 1,
    shadowMapSize: 0,
    anisotropy: 1,
    normalMaps: false,
    antialias: false,
    foliageScale: 0.5,
    cloudCount: 5,
    postprocessing: false,
  },
  medium: {
    dprMax: 1.5,
    shadowMapSize: 1024,
    anisotropy: 4,
    normalMaps: true,
    antialias: true,
    foliageScale: 1,
    cloudCount: 9,
    postprocessing: false,
  },
  // 1536 instead of 2048: with the frustum fitted to the plaza (LIGHTING.shadow.extent) the texel
  // density is the same, and the shadow map costs 9 MB instead of 16 MB (see BUDGET).
  high: {
    dprMax: 1.5,
    shadowMapSize: 1536,
    anisotropy: 8,
    normalMaps: true,
    antialias: true,
    foliageScale: 1,
    cloudCount: 12,
    postprocessing: true,
  },
};

/** Tier used on a normal desktop, and on a coarse-pointer (phone/tablet) device. */
export const DEFAULT_QUALITY: QualityTier = "medium";
export const TOUCH_QUALITY: QualityTier = "low";

/** One step down when the frame rate drops; `low` is the floor. */
export function lowerQuality(tier: QualityTier): QualityTier {
  if (tier === "high") return "medium";
  return "low";
}

/**
 * What a device needs for the automatic step up to `high` (docs/adr/0011): the composer's render
 * targets are about a hundred megabytes at a typical desktop size. A device that reports less memory
 * than this, or a GPU with a small maximum texture size, stays on `medium`. The URL override
 * (`?quality=high`) skips this check: it is the visitor's own choice.
 */
export const HIGH_TIER_REQUIREMENTS = {
  /** `navigator.deviceMemory` (rounded gigabytes, Chromium only). Unknown memory passes. */
  minDeviceMemoryGb: 4,
  /** `gl.capabilities.maxTextureSize`: below this the GPU is a phone / integrated-class part. */
  minMaxTextureSize: 8192,
} as const;

/** What the step up looks at; `deviceMemoryGb` is undefined where the browser does not say. */
export interface DeviceCapability {
  deviceMemoryGb: number | undefined;
  maxTextureSize: number;
}

/** May the automatic step up reach `high` on this device? */
export function canReachHighTier(device: DeviceCapability): boolean {
  const { minDeviceMemoryGb, minMaxTextureSize } = HIGH_TIER_REQUIREMENTS;
  const memoryOk =
    device.deviceMemoryGb === undefined || device.deviceMemoryGb >= minDeviceMemoryGb;
  return memoryOk && device.maxTextureSize >= minMaxTextureSize;
}

/**
 * One step up when the frame rate stays high; `high` is the ceiling. A touch device never steps
 * up past `TOUCH_QUALITY` (battery and heat), `low` only rises when the device is not touch, and
 * `high` is only reached on a device that passes `canReachHighTier` (when `device` is given).
 */
export function raiseQuality(
  tier: QualityTier,
  touch: boolean,
  device: DeviceCapability | null = null,
): QualityTier {
  if (touch) return tier;
  if (tier === "low") return "medium";
  if (device !== null && !canReachHighTier(device)) return tier;
  return "high";
}
