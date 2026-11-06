/**
 * Graphics quality tiers. Plain data (no three types): `src/three` turns it into renderer and
 * material settings. The tier is chosen once from the device, steps down at runtime when the frame
 * rate drops and steps up again (never on a touch device) when it stays high (PerformanceMonitor).
 * `high` is reached by that automatic step up, or on purpose with the URL override
 * `?quality=low|medium|high` (docs/adr/0011) or the "Kalite" setting (docs/adr/0012). An override is the
 * visitor's choice, so the automatic step up is off while it is set; the step down stays. A manual
 * setting locks the tier: no automatic step at all (`qualityPlan`).
 */
import type { QualitySetting } from "./settings";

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

/** What decides the tier: the "Kalite" setting, the URL override and the kind of device. */
export interface QualityPlanInput {
  setting: QualitySetting;
  /** The tier `?quality=` asked for, or null. */
  override: QualityTier | null;
  /** A coarse-pointer (phone/tablet) device. */
  touch: boolean;
}

export interface QualityPlan {
  /** The tier the scene starts on. */
  start: QualityTier;
  /** A manual tier: nothing changes it but the visitor. */
  locked: boolean;
  /** The frame rate may raise the tier. */
  allowStepUp: boolean;
  /** The frame rate may lower the tier. */
  allowStepDown: boolean;
}

/**
 * The one place that combines the three sources (docs/adr/0011, docs/adr/0012). Precedence: the URL
 * override (the old rule: the start tier, no automatic step up, the step down stays) > a manual
 * setting (the start tier, locked: no automatic step either way) > "auto" (the device default,
 * the frame rate steps the tier down, and up where the device allows).
 */
export function qualityPlan(input: QualityPlanInput): QualityPlan {
  const { setting, override, touch } = input;
  if (override !== null) {
    return { start: override, locked: false, allowStepUp: false, allowStepDown: true };
  }
  if (setting !== "auto") {
    return { start: setting, locked: true, allowStepUp: false, allowStepDown: false };
  }
  return {
    start: touch ? TOUCH_QUALITY : DEFAULT_QUALITY,
    locked: false,
    allowStepUp: !touch,
    allowStepDown: true,
  };
}

/** What the performance monitor reports: sustained low frame rate, sustained high, too many swings. */
export type AutomaticStep = "decline" | "incline" | "fallback";

/**
 * The tier after an automatic step. A step the plan does not allow leaves the tier as it is, so the
 * guard needs no rule of its own. A swing storm ("fallback") only matters on `high`: the device
 * cannot hold it, so settle one tier below.
 */
export function automaticTier(
  step: AutomaticStep,
  tier: QualityTier,
  plan: QualityPlan,
  touch: boolean,
  device: DeviceCapability | null,
): QualityTier {
  if (step === "incline") return plan.allowStepUp ? raiseQuality(tier, touch, device) : tier;
  if (!plan.allowStepDown) return tier;
  if (step === "fallback") return tier === "high" ? lowerQuality(tier) : tier;
  return lowerQuality(tier);
}

/** What a change of the "Kalite" setting does to the running scene. */
export interface SettingChange {
  /** The tier to switch to now, or null to leave it. */
  quality: QualityTier | null;
  /** The URL override stops counting: the visitor's latest choice replaces it. */
  dropOverride: boolean;
}

/**
 * The setting was read or changed while the scene runs. A change made on purpose (`previous` is the
 * value before it) replaces the URL override for the rest of the session; a manual tier then
 * applies at once, and "Otomatik" leaves the tier where it is (the frame rate takes over from there).
 * `previous` is null the first time the scene looks at the setting: nothing changed, but a manual
 * tier that the start tier does not match yet (the saved setting arrived late) still applies.
 */
export function settingChange(input: {
  previous: QualitySetting | null;
  setting: QualitySetting;
  override: QualityTier | null;
  touch: boolean;
  current: QualityTier;
}): SettingChange {
  const { previous, setting, override, touch, current } = input;
  const changed = previous !== null && previous !== setting;
  const dropOverride = changed && override !== null;
  const plan = qualityPlan({ setting, override: dropOverride ? null : override, touch });
  return { quality: plan.locked && plan.start !== current ? plan.start : null, dropOverride };
}

/**
 * Turkish note the settings panel can show under the "Kalite" choice: the one part of a tier that
 * cannot change on a running scene is antialiasing (it belongs to the WebGL context, docs/adr/0011
 * addendum). Everything else applies at once.
 */
export const QUALITY_NEXT_LOAD_NOTE =
  "Kenar yumuşatma bir sonraki yüklemede uygulanır; diğer her şey hemen değişir.";
