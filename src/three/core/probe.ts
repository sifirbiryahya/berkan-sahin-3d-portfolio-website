import { districtAt, type DistrictId } from "@/config/districts";
import { DEFAULT_QUALITY, type QualityTier } from "@/config/quality";
import type { HouseId } from "@/config/routes";
import type { SceneView } from "@/config/scene";
import type { VehicleId } from "@/config/vehicleTypes";
import type { GroundSampleName } from "@/config/world";
import type { NavigationPhase } from "@/store/navigation";

/**
 * Read-only counters the page exposes as `window.__scene`, so end-to-end tests can prove that the
 * canvas keeps its identity across navigation, that frames stop on interior pages and that a lost
 * context is handled. No personal or sensitive data is in here.
 */
/** A house on the screen: the middle of its walls and the box around its corners (CSS pixels). */
export interface HouseScreen {
  x: number;
  y: number;
  visible: boolean;
  left: number;
  top: number;
  right: number;
  bottom: number;
}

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
    /** The district the character stands in (docs/adr/0019), or null on the square and the paths. */
    district: DistrictId | null;
  };
  /** How many districts have been built (they come after the square is ready, docs/adr/0019). */
  districtsBuilt: number;
  /** Camera orbit distance after smoothing (the wheel zooms between the configured limits). */
  zoom: number;
  /** The navigation phase and the house the pointer or focus lights up (stage 6). */
  phase: NavigationPhase;
  /** The running door sequence, if any (stage names as in `store/sequence`). */
  sequence: { kind: "enter" | "exit"; stage: string } | null;
  /** The kind of walk request waiting for the exit to end, if any (docs/adr/0010). */
  queued: "ground" | "house" | "home" | "district" | null;
  /** How far the camera has dollied towards a door, 0..1. */
  dolly: number;
  highlighted: HouseId | null;
  /** How far each door is open, 0..1. */
  doorOpen: Record<HouseId, number>;
  /** Screen position (CSS pixels, canvas-relative) of each house's body: a click target for tests. */
  houseScreen: Record<HouseId, HouseScreen>;
  /**
   * Screen position (CSS pixels, canvas-relative) of each named ground sample point
   * (`GROUND_SAMPLES`): a click or tap target that does not depend on the camera framing.
   */
  groundScreen: Record<GroundSampleName, { x: number; y: number; visible: boolean }>;
  /** The time of day the square shows (stage 11): the hour aimed at, and how much night it is (0..1). */
  timeOfDay: { hour: number; night: number };
  /**
   * The square's activities (stages 11, 12C and 12D): what the character does, on which seat, on
   * which apparatus or station (and how its body is held, how many repetitions it has done) or with
   * which animal, and where on the screen the first swing seat, each thing of the "Aletler" lists
   * (`usableScreen`, by id) and the first animal are (click targets).
   */
  life: {
    activity:
      | "none"
      | "heading"
      | "seated"
      | "using"
      | "exercising"
      | "driving"
      | "riding"
      | "playing"
      | "petting";
    seat: string | null;
    animal: string | null;
    apparatus: string | null;
    /** The gym station being exercised on (12D), and the repetitions that reached their top. */
    station: string | null;
    reps: number;
    posture: string;
    /**
     * The vehicle the character drives, else the motor boat of the pier (12E): which, where it is, which way it points (radians, 0 = +z), how fast
     * it goes, what the character does with it and whether it is at its dock.
     */
    vehicle: {
      id: VehicleId;
      x: number;
      z: number;
      yaw: number;
      speed: number;
      phase: "none" | "boarding" | "driving" | "returning";
      docked: boolean;
    };
    /** The bumper cars (18): where each is (the visitor's first), and how many times two have met. */
    bumper: { cars: { x: number; z: number }[]; bumps: number };
    /** Where each balloon of the balloon game is on the canvas (18), while it is played. */
    balloonScreen: { x: number; y: number; visible: boolean }[];
    /**
     * The fun-fair ride the character rides (12F): which, its place on it, how far it is (`waiting`,
     * `boarding`, `running`, `stopping`), the ride's turn in radians (the swing angle for the ship) and
     * the height of the rider's seat over the ground. `id` "none" when it rides nothing.
     */
    ride: {
      id: string;
      slot: number;
      phase: "none" | "waiting" | "climbing" | "boarding" | "running" | "stopping" | "leaving";
      angle: number;
      seatY: number;
    };
    swingScreen: { x: number; y: number; visible: boolean };
    usableScreen: Record<string, { x: number; y: number; visible: boolean }>;
    animalScreen: { x: number; y: number; visible: boolean; id: string | null };
  };
  /** The character on the screen: its middle, its height in pixels and whether the beacon marks it. */
  characterScreen: { x: number; y: number; heightPx: number; beacon: boolean };
  /** The camera framing: the smoothed aspect, the fit scale of that aspect and the orbit distance. */
  framing: { aspect: number; fitScale: number; distance: number };
  /** Renderer counters of the last sampled frame (the budget script reads them in production). */
  render: { calls: number; triangles: number; geometries: number; textures: number };
  /** Milliseconds the scene setup took, per step; 0 until the step has finished. */
  timing: { buildMs: number; compileMs: number };
  /** The quality tier in force and whether the post-processing composer is rendering (stage 8). */
  quality: QualityTier;
  postfx: boolean;
  /** What the canvas shows: the square, a walkable room, or nothing (docs/adr/0013). */
  view: SceneView;
  /**
   * Screen positions (CSS pixels, canvas-relative) of places in the walkable room that is shown:
   * click or tap targets for tests, independent of the camera framing. `visible` is false for all
   * of them when no room is shown.
   */
  roomScreen: Record<RoomSampleName, { x: number; y: number; visible: boolean }>;
  /** Where the first-person view of a room looks, in degrees (yaw 0 = +z, pitch 0 = level). */
  roomLook: { yawDeg: number; pitchDeg: number };
}

/** Places of a room the probe publishes: a free spot of the floor, the mat at the way out, the screen. */
export const ROOM_SAMPLE_NAMES = ["floor", "exit", "screen"] as const;
export type RoomSampleName = (typeof ROOM_SAMPLE_NAMES)[number];

declare global {
  interface Window {
    __scene?: SceneProbe;
  }
}

function emptyHouseScreen(): HouseScreen {
  return { x: 0, y: 0, visible: false, left: 0, top: 0, right: 0, bottom: 0 };
}

export function getProbe(): SceneProbe {
  window.__scene ??= {
    frames: 0,
    frameloop: "never",
    contextLosses: 0,
    player: {
      x: 0,
      z: 0,
      speed: 0,
      moving: false,
      targetX: 0,
      targetZ: 0,
      moves: 0,
      district: null,
    },
    districtsBuilt: 0,
    zoom: 0,
    phase: "idle",
    sequence: null,
    queued: null,
    dolly: 0,
    highlighted: null,
    doorOpen: { about: 0, cv: 0, posts: 0, contact: 0 },
    houseScreen: {
      about: emptyHouseScreen(),
      cv: emptyHouseScreen(),
      posts: emptyHouseScreen(),
      contact: emptyHouseScreen(),
    },
    groundScreen: {
      plazaEast: { x: 0, y: 0, visible: false },
      plazaWest: { x: 0, y: 0, visible: false },
    },
    timeOfDay: { hour: 0, night: 0 },
    life: {
      activity: "none",
      seat: null,
      animal: null,
      apparatus: null,
      station: null,
      reps: 0,
      posture: "stand",
      vehicle: { id: "boat", x: 0, z: 0, yaw: 0, speed: 0, phase: "none", docked: true },
      bumper: { cars: [], bumps: 0 },
      balloonScreen: [],
      ride: { id: "none", slot: -1, phase: "none", angle: 0, seatY: 0 },
      swingScreen: { x: 0, y: 0, visible: false },
      usableScreen: {},
      animalScreen: { x: 0, y: 0, visible: false, id: null },
    },
    characterScreen: { x: 0, y: 0, heightPx: 0, beacon: false },
    framing: { aspect: 0, fitScale: 1, distance: 0 },
    render: { calls: 0, triangles: 0, geometries: 0, textures: 0 },
    timing: { buildMs: 0, compileMs: 0 },
    quality: DEFAULT_QUALITY,
    postfx: false,
    view: "hidden",
    roomScreen: {
      floor: { x: 0, y: 0, visible: false },
      exit: { x: 0, y: 0, visible: false },
      screen: { x: 0, y: 0, visible: false },
    },
    roomLook: { yawDeg: 0, pitchDeg: 0 },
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
  probe.player.district = districtAt(player.follower)?.id ?? null;
}

export function publishZoom(probe: SceneProbe, zoom: number): void {
  probe.zoom = zoom;
}

export function publishFraming(
  probe: SceneProbe,
  aspect: number,
  fitScale: number,
  distance: number,
): void {
  probe.framing.aspect = aspect;
  probe.framing.fitScale = fitScale;
  probe.framing.distance = distance;
}
