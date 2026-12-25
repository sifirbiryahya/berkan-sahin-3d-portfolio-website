import { ROUTES } from "./routes";

/** Constants of the persistent 3D scene host (docs/adr/0002). Plain data, no three types. */

/** The scene runs (frameloop "always") only on this route; elsewhere it is hidden and paused. */
export const SCENE_ROUTE = ROUTES.square;

/**
 * What the persistent canvas shows (docs/adr/0013): the square, the walkable room of the interior
 * page the visitor is on, or nothing (hidden and paused: every other page, and simple mode).
 */
export type SceneView = "square" | "room" | "hidden";

/** A frame longer than this is treated as this long, so a resume or hitch cannot make a huge step. */
export const MAX_FRAME_DT_S = 0.1;

/** Loading the scene (chunk + textures) may take this long before the 2D menu takes over. */
export const SCENE_LOAD_TIMEOUT_MS = 45_000;

/**
 * Before the scripts have run (or when they never do) a CSS-only timer lifts the server-rendered
 * loading screen after this many seconds so the page behind it becomes usable (globals.css,
 * `--loading-give-up`). Hydration cancels it; the load timeout above takes over from there.
 */
export const LOADING_GIVE_UP_S = 30;

/** After a lost WebGL context: wait this long for a restore before giving up (2D fallback). */
export const CONTEXT_RESTORE_TIMEOUT_MS = 4000;

/** PerformanceMonitor: frame-rate band that is acceptable (fps at a 60 Hz display). */
export const PERFORMANCE_BOUNDS = { low: 48, high: 58 } as const;
/**
 * More changes of direction (good to bad or back) than this: the device cannot hold the upper tier,
 * which is not tried again (stepping down stays).
 */
export const PERFORMANCE_MAX_SWINGS = 3;
/** Wait this long after the scene is ready before the monitor starts measuring (shader compile). */
export const PERFORMANCE_START_DELAY_MS = 2000;

/**
 * useFrame priorities. R3F runs lower numbers first, and only a positive priority takes over
 * rendering, so everything is negative except the three render takeovers at the end. In run order:
 * - shadowGuard: before anything draws, asks for the static shadow when a light has none yet;
 * - character: the player moves;
 * - ambient: flags, fountain jets and boats (own accumulated time);
 * - body: the player's body, the target marker, the doors and the door light animate;
 * - transition: writes the dolly the camera reads;
 * - camera: follows the new position;
 * - labels: projects the house labels after the camera moved, before the render;
 * - postFxReset (0.5): the composer's counter reset, after ReadySignal (priority 0) read the
 *   previous frame's counters and before the composer draws;
 * - holdRender (1): holds the first frame until the shaders are compiled;
 * - postFx (2): the composer is the renderer while it is mounted (high tier).
 */
export const FRAME_PRIORITY = {
  /** The time of day is advanced before anything reads it (lights, sky, sea; stage 11). */
  timeOfDay: -5,
  shadowGuard: -4,
  /** The keys walk a room's visitor before the character's own step (docs/adr/0014). */
  roomKeys: -3.5,
  /** The keys walk the character outdoors the same way, before its own step (docs/adr/0019). */
  squareKeys: -3.5,
  /** The boat is stepped (and the driver's keys read) before the activity seats the rider on it (stage 12E). */
  vehicle: -3.3,
  /** The fun fair's rides are stepped before the activity seats the rider on them (stage 12F). */
  rides: -3.25,
  /** The square's activities (sitting, swinging, petting) place a seated body before it is drawn. */
  life: -3.2,
  character: -3,
  ambient: -2.5,
  body: -2,
  transition: -1.5,
  camera: -1,
  /** The districts are shown or hidden by the camera's new position (docs/adr/0019). */
  districts: -0.75,
  labels: -0.5,
  postFxReset: 0.5,
  holdRender: 1,
  postFx: 2,
} as const;

/** The shader precompile may take this long; "ready" is announced anyway when it never finishes. */
export const SHADER_COMPILE_TIMEOUT_MS = 5000;

/** How often the programs that compile in the background are asked whether they are done. */
export const SHADER_READY_POLL_MS = 10;

/** Frames to render after the content mounted before the scene is announced as ready. */
export const READY_AFTER_FRAMES = 2;

/**
 * How the single loading percentage is split: the texture download (drei's loading manager), the
 * baked model files (docs/adr/0021), the staged world build and the shader precompile. The shares
 * add up to 1.
 */
export const LOAD_PROGRESS_SHARES = {
  textures: 0.4,
  models: 0.1,
  build: 0.3,
  compile: 0.2,
} as const;

/** The loading percentage is whole numbers from 0 to this. */
export const PROGRESS_MAX_PERCENT = 100;

/**
 * Relative cost of each world build stage (any common unit): the build progress is the finished
 * weight over the total weight. The keys are the stage kinds used by `worldBuildStages`.
 */
export const BUILD_STAGE_WEIGHTS = {
  groundDisc: 6,
  groundLand: 1,
  groundFar: 2,
  groundAssemble: 1,
  houseStep: 2,
  fountain: 1,
  trees: 2,
  bushes: 2,
  props: 2,
  clutter: 1,
  treehouse: 1,
  pier: 1,
  lighthouse: 1,
  boat: 1,
  castle: 2,
  groundCover: 2,
  forest: 2,
  mountainLayer: 1,
  mountainAssemble: 1,
} as const;

/**
 * Relative cost of the district build stages (docs/adr/0019), built after the square is shown: the
 * shell, one step of a district's content (the garden has dozens, each kept to about 10 ms, so a slow CPU still gets a frame between them) and the
 * last stage of the content (merging what the steps made into meshes; the whole of a district that
 * has no steps).
 */
export const DISTRICT_BUILD_WEIGHTS = { shell: 1, step: 1, content: 1 } as const;

/**
 * A finished world build that no mounted component has claimed within this time is dropped and
 * freed (the scene was unmounted while it was still loading).
 */
export const WORLD_BUILD_UNCLAIMED_TTL_MS = 10_000;

/**
 * The loading screen names the part of the work that is running. A stage ends at the cumulative
 * share of the parts before it (see `LOAD_PROGRESS_SHARES`), so the label follows the one percentage.
 */
export const LOADING_STAGES = [
  {
    untilPercent: Math.round(
      (LOAD_PROGRESS_SHARES.textures + LOAD_PROGRESS_SHARES.models) * PROGRESS_MAX_PERCENT,
    ),
    label: "Dokular yükleniyor",
  },
  {
    untilPercent: Math.round(
      (LOAD_PROGRESS_SHARES.textures + LOAD_PROGRESS_SHARES.models + LOAD_PROGRESS_SHARES.build) *
        PROGRESS_MAX_PERCENT,
    ),
    label: "Meydan kuruluyor",
  },
  { untilPercent: PROGRESS_MAX_PERCENT, label: "Işık ve gölgeler hazırlanıyor" },
] as const;

/**
 * How the displayed percentage and the compass needle follow the real one. The number eases
 * towards the real percentage (it never jumps), the needle swings from `startOffsetDeg` degrees
 * away from north to north as loading completes.
 */
export const LOADING_DISPLAY = {
  /** Easing rate (1/s): the share of the remaining distance covered per second is 1 - e^-rate. */
  easeRate: 5,
  /** The displayed percentage never moves slower than this (percent per second) while behind. */
  minSpeedPerSecond: 8,
  /** Once the real percentage is complete the display catches up within about this long (s). */
  finishSeconds: 0.35,
  /** Closer than this to the real percentage the displayed one lands on it. */
  snapDistance: 0.05,
  /** The needle starts this far (degrees) off north, against the clock. */
  needleStartOffsetDeg: 300,
  /** Milliseconds in a second (the animation clock is in milliseconds). */
  msPerSecond: 1000,
} as const;

export const SCENE_TEXT = {
  loading: "Meydan yükleniyor",
  unsupportedTitle: "3D meydan bu tarayıcıda açılamadı",
  unsupportedBody: "Sayfalara aşağıdaki menüden ulaşabilirsiniz.",
} as const;

export const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

/** Gentle motion of the sailing ships (own accumulated time; none under reduced motion). */
export const BOAT_MOTION = {
  bobAmplitude: 0.1,
  bobSpeed: 1.1,
  /** Bow up and down (radians) and sideways roll (radians); the roll runs at this share of the speed. */
  pitchAmplitude: 0.03,
  rollAmplitude: 0.045,
  rollSpeed: 0.8,
  rollRatio: 1.3,
  /** Slow swing about the heading, as if at anchor: degrees and speed. */
  swayDeg: 3,
  swaySpeed: 0.21,
  /** Each boat starts this far (radians) further into the cycle than the previous one. */
  phaseStep: 1.7,
  /** The moored motor boat (stage 12E): it bobs and sways like the sailing ships, a little livelier (it is small). */
  motor: { bobAmplitude: 0.07, pitchAmplitude: 0.025, rollAmplitude: 0.04, swayDeg: 2, phase: 0.6 },
} as const;

/** The probe's renderer counters are refreshed every this many frames (cheap, production too). */
export const PROBE_RENDER_EVERY_FRAMES = 30;

/** Development-only tools (stripped from the production build). */
export const DEV_TOOLS = {
  /** The renderer counters are written to the overlay every this many frames. */
  statsEveryFrames: 30,
} as const;
