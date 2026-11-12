import { CHARACTER } from "./character";
import type { RectWalkArea } from "./navigation";
import { ROOM_SHELL, type RoomId, type RoomItem, type RoomItemKind, type Wall } from "./rooms";
import type { HouseId } from "./routes";

/**
 * The walkable interiors (docs/adr/0013): which houses have a room the character can walk in, where
 * it appears, where the way out is and where the projection screen hangs. Plain data (metres,
 * degrees) in the room's own frame (`config/rooms.ts`: x right, +z towards the open front, the
 * floor at y = 0).
 *
 * A house without an entry here keeps its 2D page only. Adding a room is adding data: an entry in
 * `INTERIOR_ROOMS` that names one of the `ROOM_PRESETS`.
 */

/** A rectangle on the floor. */
export interface RoomZone {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** A place to stand: `yawDeg` 0 faces +z (the open front), 180 faces the back wall. */
export interface RoomPose {
  x: number;
  z: number;
  yawDeg: number;
}

/** The places in a room that offer something when the character stands there: the way out. */
export type RoomZoneId = "exit";

/**
 * The projection: a picture the projector throws onto a bare stretch of a wall (docs/adr/0014).
 */
export interface ProjectionScreen {
  wall: Wall;
  /** Along the wall (x on the back wall, z on the side walls) and the height of its centre. */
  at: number;
  y: number;
  width: number;
  height: number;
  /** Where "go to the projection" walks to: close enough to read it. */
  approach: RoomPose;
}

/** A way into another room of the same house (none yet: every house has one room). */
export interface RoomPortal {
  id: string;
  zone: RoomZone;
  toRoom: RoomId;
  arrive: RoomPose;
}

/**
 * An item of the preset that the walkable room leaves out, matched by its kind and its place: on a
 * wall (`wall`, `at`) or on the floor (`x`, `z`).
 */
export type RoomItemRef =
  { kind: RoomItemKind; wall: Wall; at: number } | { kind: RoomItemKind; x: number; z: number };

export interface WalkableRoom {
  id: HouseId;
  /** The look of the room: one of `ROOM_PRESETS`. */
  presetId: RoomId;
  /** Turkish name, read out and shown in the room's toolbar. */
  label: string;
  /** Where the character appears (on the threshold) and where it then walks to. */
  entry: RoomPose;
  spawn: RoomPose;
  /** The way out: in front of the door. */
  exit: { zone: RoomZone; approach: RoomPose };
  /** The closed door in the front wall: its centre's x, its width and its height (metres). */
  door: { x: number; width: number; height: number };
  screen: ProjectionScreen | null;
  /** A free spot of the floor (end-to-end tests click it; nothing else reads it). */
  sample: { x: number; z: number };
  portals: readonly RoomPortal[];
  /**
   * What the walkable room changes in the preset. The offline picture of the room (the page
   * backdrop) is built from the preset alone, so these never reach it.
   */
  removeItems: readonly RoomItemRef[];
  extraItems: readonly RoomItem[];
}

const FACE_BACK_WALL = 180;
const FACE_FRONT = 0;
/** From the spawn point straight at the middle of the projection (atan2 of the way there). */
const FACE_PROJECTION = -167;

export const INTERIOR_ROOMS: Partial<Record<HouseId, WalkableRoom>> = {
  cv: {
    id: "cv",
    presetId: "cv",
    label: "CV Odası",
    entry: { x: 0, z: 3.4, yawDeg: FACE_BACK_WALL },
    // A few steps in, turned to the projection: the CV is on the screen as soon as the room is.
    spawn: { x: -1, z: 1.6, yawDeg: FACE_PROJECTION },
    exit: {
      zone: { minX: -0.9, maxX: 0.9, minZ: 2.7, maxZ: 3.8 },
      approach: { x: 0, z: 3.2, yawDeg: FACE_FRONT },
    },
    door: { x: 0, width: 1.1, height: 2.15 },
    // On the bare left half of the back wall, between the skirting and the top rail: 2:1, the
    // shape of its picture (`ROOM_SCREEN.aspect`).
    screen: {
      wall: "back",
      at: -2.3,
      y: 1.675,
      width: 3.9,
      height: 1.95,
      // Close enough to read: the picture fills most of a desktop window from here.
      approach: { x: -2.3, z: -1.2, yawDeg: FACE_BACK_WALL },
    },
    sample: { x: -2, z: 1.2 },
    portals: [],
    // The two dim paintings make way for the projection; the desk is replaced by one with a laptop.
    removeItems: [
      { kind: "frame", wall: "back", at: -3.3 },
      { kind: "frame", wall: "back", at: -1.15 },
      { kind: "desk", x: 1.1, z: -3.0 },
    ],
    // What the room is about, from the owner's CV: the projector that throws it on the wall; a
    // laptop for the software skills; a model ship and a ship's wheel for the shipyard internship;
    // a globe and a banner for the interest in history.
    extraItems: [
      // Hung from the ceiling between two beams, over and behind the visitor's head on arrival.
      {
        kind: "projector",
        place: { x: -2.3, z: 2, yawDeg: FACE_BACK_WALL },
        height: 2.5,
        mount: "ceiling",
      },
      {
        kind: "desk",
        place: { x: 1.1, z: -3.0, yawDeg: 0 },
        width: 1.6,
        things: [
          { thing: "lantern", u: -0.36, v: -0.2 },
          { thing: "laptop", u: 0.02, v: -0.05, yawDeg: 0 },
          { thing: "mug", u: 0.36, v: 0.12 },
          { thing: "papers", u: -0.3, v: 0.22, yawDeg: 12 },
        ],
      },
      { kind: "shipModel", place: { x: 3.4, z: -3.78, yawDeg: 0 }, y: 2.72, length: 0.75 },
      { kind: "shipWheel", place: { wall: "right", at: 1.7 }, y: 1.95, radius: 0.42 },
      { kind: "globe", place: { x: -3.45, z: 2.5, yawDeg: 0 } },
      { kind: "banner", place: { wall: "left", at: 0.6 }, y: 1.8, width: 0.6, height: 1.6 },
    ],
  },
};

/** The walkable room of a house, or null when it has none (its page is 2D only). */
export function roomFor(houseId: HouseId | null): WalkableRoom | null {
  return houseId === null ? null : (INTERIOR_ROOMS[houseId] ?? null);
}

/** Navigation inside a room: a finer grid than the square's, for a smaller body. */
export const ROOM_NAV = {
  cellSizeM: 0.2,
  agent: { radiusM: 0.27, skinM: 0.1 },
  /** The panelling, the posts and the skirting stand this far proud of the walls. */
  wallInsetM: 0.15,
  /** A click this far outside the floor still walks to the nearest place; farther is ignored. */
  clickMarginM: 2,
} as const;

/** Where the character's centre may be: the floor, less the four walls and the body. */
export function roomWalkArea(
  shell: { width: number; depth: number } = ROOM_SHELL,
  nav: typeof ROOM_NAV = ROOM_NAV,
): RectWalkArea {
  const inset = nav.wallInsetM + nav.agent.radiusM + nav.agent.skinM;
  return {
    kind: "rect",
    minX: -shell.width / 2 + inset,
    maxX: shell.width / 2 - inset,
    minZ: -shell.depth / 2 + inset,
    maxZ: shell.depth / 2 - inset,
  };
}

/**
 * The character indoors: drawn at its model size (the square enlarges it for the far camera, a
 * 3.1 m room does not need that) and walking at a pace that fits a nine metre room.
 */
export const ROOM_CHARACTER = {
  scale: 1,
  motion: {
    ...CHARACTER.motion,
    maxSpeedMps: 2.6,
    accelerationMps2: 9,
    decelerationMps2: 9,
  },
} as const;

/**
 * The first-person view of a room (docs/adr/0014): the camera is the visitor's eyes. W A S D (or
 * the arrow keys) walk, dragging looks around, and a walk along a route (a tap, a toolbar button)
 * turns the view the way it goes.
 */
export const ROOM_FPS = {
  eyeHeightM: 1.6,
  /** Vertical field of view in the room (the square's camera has its own, set back on leaving). */
  fovDeg: 70,
  /** The near plane: close enough to walk up to a wall without cutting into it. */
  nearM: 0.05,
  /** The far plane: the room and the view behind its window (keeps depth precise near the wall). */
  farM: 40,
  /** How far the view may tilt up and down from level. */
  pitchLimitDeg: 70,
  /** Turn per pixel dragged: a finger covers less of the room per pixel than a mouse. */
  look: { mouseRadPerPx: 0.0042, touchRadPerPx: 0.0065 },
  /** The left and right arrow keys turn the view at this rate. */
  keyTurnDegPerS: 110,
  /** Walking with the keys: top speed and how fast it is reached and lost. */
  walk: { maxSpeedMps: 2.2, accelerationMps2: 10, decelerationMps2: 14 },
  /**
   * While the character walks a route, the view eases to the way it walks (rate per second), and
   * levels out; the turn at the end of a requested walk is followed the same way.
   */
  autoTurnRate: 6,
  autoPitchRate: 4,
  /** The part of the canvas the view is centred in is never smaller than this share of it. */
  minFrameShare: 0.3,
  /**
   * "Go to the projection" stands back until the whole CV takes at most these shares of the view
   * (`readingPose`): farther on a narrow screen than on a wide one.
   */
  reading: { widthShare: 0.92, heightShare: 0.8 },
} as const;

/**
 * The light of a room at run time (the offline picture has its own, with a light per lamp): the
 * preset's sky light and sun, and a few of its lamps as point lights without shadows. The sun's
 * shadow is drawn once (the furniture does not move).
 */
export const ROOM_LIGHT = {
  hemisphereGain: 1.5,
  sunGain: 1.3,
  /** Lamps lit per quality tier (the nearest to the middle of the room first). */
  lamps: { low: 0, medium: 2, high: 2 },
  lamp: { intensity: 7, distance: 8, decay: 2 },
  shadow: { mapSize: 1024, span: 7, distance: 14, depth: 40, bias: -0.0004, normalBias: 0.03 },
  /** Behind the open walls: the dark of the house around the room. */
  background: "#150d09",
} as const;

export const ROOM_INTERACTION = {
  /** A zone is left this far outside its edge (so standing on the edge does not flicker). */
  zoneHysteresisM: 0.2,
  /** A requested walk that ends within this of its goal counts as having arrived (the character turns). */
  arriveTurnM: 0.35,
} as const;

export const ROOM_TIMING = {
  /** Frames that must have really rendered before the room is shown. */
  readyFrames: 3,
  /** A room that is not ready after this long gives way to the 2D page. */
  readyTimeoutMs: 6000,
} as const;

/** Turkish strings of a walkable room (its toolbar and what is read out). */
export const ROOM_TEXT = {
  toolbarLabel: "Oda kontrolleri",
  goToScreen: "Projeksiyona git",
  leave: "Dışarı çık",
  pageView: "Sayfa görünümü",
  walkRoom: "Odayı gez",
  hint: "Yürümek için W A S D veya ok tuşları; bakmak için sürükleyin.",
  touchHint: "Bakmak için sürükleyin; yürümek için zemine dokunun.",
  /** For screen readers: the projection is a picture, its text is the page view. */
  textAlternative: "Duvardaki CV'nin metin hâli Sayfa görünümündedir.",
  enterKey: "Enter",
  announce: {
    entered:
      "içindesiniz. CV duvara yansıtılıyor; metin hâli için Sayfa görünümü düğmesini kullanın. W A S D veya ok tuşlarıyla yürüyebilirsiniz.",
    atExit: "Kapının önündesiniz. Enter ile dışarı çıkabilirsiniz.",
    leaving: "Dışarı çıkılıyor.",
  },
} as const;
