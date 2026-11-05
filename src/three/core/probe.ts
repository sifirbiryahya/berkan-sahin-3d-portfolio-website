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
