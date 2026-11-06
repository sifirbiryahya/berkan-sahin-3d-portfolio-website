import { DEFAULT_QUALITY, type QualityTier } from "@/config/quality";
import type { HouseId } from "@/config/routes";
import type { NavigationPhase } from "@/store/navigation";

/**
 * Read-only counters the page exposes as `window.__scene`, so end-to-end tests can prove that the
 * canvas keeps its identity across navigation, that frames stop on interior pages and that a lost
 * context is handled. No personal or sensitive data is in here.
 */
export interface SceneProbe {
  /** Frames rendered since the scene mounted. */
  frames: number;
  /** Current render mode of the canvas. */
  frameloop: "always" | "never";
  /** Number of `webglcontextlost` events seen. */
  contextLosses: number;
  /** The character: position, speed, whether it walks, where it walks to, accepted clicks. */
  player: {
    x: number;
    z: number;
    speed: number;
    moving: boolean;
    targetX: number;
    targetZ: number;
    moves: number;
  };
  /** Camera orbit distance after smoothing (the wheel zooms between the configured limits). */
  zoom: number;
  /** The navigation phase and the house the pointer or focus lights up (stage 6). */
  phase: NavigationPhase;
  /** The running door sequence, if any (stage names as in `store/sequence`). */
  sequence: { kind: "enter" | "exit"; stage: string } | null;
  /** The kind of walk request waiting for the exit to end, if any (docs/adr/0010). */
  queued: "ground" | "house" | "home" | null;
  /** How far the camera has dollied towards a door, 0..1. */
  dolly: number;
  highlighted: HouseId | null;
  /** How far each door is open, 0..1. */
  doorOpen: Record<HouseId, number>;
  /** Screen position (CSS pixels, canvas-relative) of each house's body: a click target for tests. */
  houseScreen: Record<HouseId, { x: number; y: number; visible: boolean }>;
  /** Renderer counters of the last sampled frame (the budget script reads them in production). */
  render: { calls: number; triangles: number; geometries: number; textures: number };
  /** Milliseconds the scene setup took, per step; 0 until the step has finished. */
  timing: { buildMs: number; compileMs: number };
  /** The quality tier in force and whether the post-processing composer is rendering (stage 8). */
  quality: QualityTier;
  postfx: boolean;
}

declare global {
  interface Window {
    __scene?: SceneProbe;
  }
}

export function getProbe(): SceneProbe {
  window.__scene ??= {
    frames: 0,
    frameloop: "never",
    contextLosses: 0,
    player: { x: 0, z: 0, speed: 0, moving: false, targetX: 0, targetZ: 0, moves: 0 },
    zoom: 0,
    phase: "idle",
    sequence: null,
    queued: null,
    dolly: 0,
    highlighted: null,
    doorOpen: { about: 0, cv: 0, posts: 0, contact: 0 },
    houseScreen: {
      about: { x: 0, y: 0, visible: false },
      cv: { x: 0, y: 0, visible: false },
      posts: { x: 0, y: 0, visible: false },
      contact: { x: 0, y: 0, visible: false },
    },
    render: { calls: 0, triangles: 0, geometries: 0, textures: 0 },
    timing: { buildMs: 0, compileMs: 0 },
    quality: DEFAULT_QUALITY,
    postfx: false,
  };
  return window.__scene;
}

/** Numbers the frame loop publishes for tests, written into the existing object (no allocation). */
export function publishPlayer(
  probe: SceneProbe,
  player: {
    follower: { x: number; z: number; speed: number; moving: boolean };
    target: { x: number; z: number };
    moveVersion: number;
  },
): void {
  probe.player.x = player.follower.x;
  probe.player.z = player.follower.z;
  probe.player.speed = player.follower.speed;
  probe.player.moving = player.follower.moving;
  probe.player.targetX = player.target.x;
  probe.player.targetZ = player.target.z;
  probe.player.moves = player.moveVersion;
}

export function publishZoom(probe: SceneProbe, zoom: number): void {
  probe.zoom = zoom;
}
