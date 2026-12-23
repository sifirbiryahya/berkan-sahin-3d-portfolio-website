/**
 * The shell every open district gets before its own content (docs/adr/0019): a floor over the
 * whole district, a fence along its outline with gaps at the gates, two tall posts at each gate and
 * a name board over the gap (the name itself is the DOM label above it). The fence's posts and rails
 * are the square's (`FENCE` in props.ts). Metres, sRGB hex.
 */
export const DISTRICT_SHELL = {
  /** The floor lies this far above the lawn (below the paths, which lie over it at the gates). */
  floorLift: 0.01,
  /** A `land` floor takes its colours from the terrain at nodes this far apart. */
  landFloorStepM: 6,
  /** Fence posts stand at most this far apart (each side is cut into equal bays). */
  maxBayM: 2.4,
  gatePost: { size: 0.24, height: 2.6, color: "#7a5a3a" },
  /** The board over the gap: its height, thickness and how far below the post tops it hangs. */
  board: { height: 0.55, thickness: 0.08, belowTop: 0.15, color: "#c9a878" },
  /** The DOM label floats this high above the gate (over the board). */
  labelHeightM: 3.4,
  /**
   * The districts are hidden beyond this distance from the camera (and shown again inside it less
   * the hysteresis), on top of three's own frustum culling. Their fine detail (the garden's petals
   * and leaves, dots from that far) is hidden beyond `detailBeyondM` already, measured from where a
   * 16:9 screen's camera would stand (`referenceEye`): from the gym and the
   * park the garden lies 80–95 m away, and its flowers alone (37k triangles) pushed the view seen
   * from the gym over the scene budget (docs/adr/0019, 12D).
   */
  view: { hideBeyondM: 140, hysteresisM: 10, detailBeyondM: 54 },
  /**
   * The build starts this long after the scene is ready at the earliest (out of the first
   * interactions; the models download meanwhile), then waits for an idle moment, but not longer
   * than `buildIdleTimeoutMs`.
   */
  buildDelayMs: 2500,
  buildIdleTimeoutMs: 3000,
} as const;
