import { ROUTES } from "./routes";

/** Constants of the persistent 3D scene host (docs/adr/0002). Plain data, no three types. */

/** The scene runs (frameloop "always") only on this route; elsewhere it is hidden and paused. */
export const SCENE_ROUTE = ROUTES.square;

/** A frame longer than this is treated as this long, so a resume or hitch cannot make a huge step. */
export const MAX_FRAME_DT_S = 0.1;

/** Loading the scene (chunk + textures) may take this long before the 2D menu takes over. */
export const SCENE_LOAD_TIMEOUT_MS = 45_000;

/** After a lost WebGL context: wait this long for a restore before giving up (2D fallback). */
export const CONTEXT_RESTORE_TIMEOUT_MS = 4000;

/** PerformanceMonitor: frame-rate band that is acceptable (fps at a 60 Hz display). */
export const PERFORMANCE_BOUNDS = { low: 48, high: 58 } as const;
export const PERFORMANCE_FLIPFLOPS = 3;
/** Wait this long after the scene is ready before the monitor starts measuring (shader compile). */
export const PERFORMANCE_START_DELAY_MS = 2000;

/**
 * useFrame priorities (R3F runs lower numbers first; only positive ones take over rendering, so
 * these stay negative): the character moves first, then its body and the target marker (`body`) animate, then the camera
 * follows the new position.
 */
export const FRAME_PRIORITY = {
  character: -3,
  body: -2,
  /** Before the camera: writes the dolly the camera reads. */
  transition: -1.5,
  camera: -1,
  /** After the camera moved, before the render (any priority above 0 would take over rendering). */
  labels: -0.5,
} as const;

/** Frames to render after the content mounted before the scene is announced as ready. */
export const READY_AFTER_FRAMES = 2;

export const SCENE_TEXT = {
  loading: "Meydan yükleniyor",
  unsupportedTitle: "3D meydan bu tarayıcıda açılamadı",
  unsupportedBody: "Sayfalara aşağıdaki menüden ulaşabilirsiniz.",
} as const;

export const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

/** Gentle motion of the sailboats (own accumulated time; none under reduced motion). */
export const BOAT_MOTION = {
  bobAmplitude: 0.08,
  bobSpeed: 1.1,
  rollAmplitude: 0.03,
  rollSpeed: 0.8,
  /** Each boat starts this far (radians) further into the cycle than the previous one. */
  phaseStep: 1.7,
} as const;

/** The probe's renderer counters are refreshed every this many frames (cheap, production too). */
export const PROBE_RENDER_EVERY_FRAMES = 30;

/** Development-only tools (stripped from the production build). */
export const DEV_TOOLS = {
  /** The renderer counters are written to the overlay every this many frames. */
  statsEveryFrames: 30,
} as const;
