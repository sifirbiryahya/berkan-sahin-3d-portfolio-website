import { ROUTES } from "./routes";

/** Constants of the persistent 3D scene host (docs/adr/0002). Plain data, no three types. */

/** The scene runs (frameloop "always") only on this route; elsewhere it is hidden and paused. */
export const SCENE_ROUTE = ROUTES.square;

/** A frame longer than this is treated as this long, so a resume or hitch cannot make a huge step. */
export const MAX_FRAME_DT_S = 0.1;

/** After a lost WebGL context: wait this long for a restore before giving up (2D fallback). */
export const CONTEXT_RESTORE_TIMEOUT_MS = 4000;

/** PerformanceMonitor: frame-rate band that is acceptable (fps at a 60 Hz display). */
export const PERFORMANCE_BOUNDS = { low: 48, high: 58 } as const;
export const PERFORMANCE_FLIPFLOPS = 3;
/** Wait this long after the scene is ready before the monitor starts measuring (shader compile). */
export const PERFORMANCE_START_DELAY_MS = 2000;

/** Frames to render after the content mounted before the scene is announced as ready. */
export const READY_AFTER_FRAMES = 2;

/** Spike-only values: the rotating cube that proves the architecture (removed with the spike). */
export const SPIKE = {
  spinRadPerS: 0.8,
  cubeSize: 2,
  cameraDistance: 6,
  cameraFov: 50,
  background: "#0b1220",
  cubeColor: "#f59e0b",
  ambient: 0.6,
  sun: 2,
  sunX: 3,
  sunY: 5,
  sunZ: 4,
  labelY: 1.6,
} as const;

export const SCENE_TEXT = {
  loading: "Meydan yükleniyor",
  unsupportedTitle: "3D meydan bu tarayıcıda açılamadı",
  unsupportedBody: "Sayfalara aşağıdaki bağlantılardan ulaşabilirsiniz.",
} as const;
