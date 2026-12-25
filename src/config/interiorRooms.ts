import { yawFacing } from "@/lib/geometry";

import { CHARACTER } from "./character";
import type { RectWalkArea } from "./navigation";
import {
  BOOKSHELF_TINT,
  ROOM_SHELL,
  type RoomId,
  type RoomItem,
  type RoomItemKind,
  type Wall,
} from "./rooms";
import type { HouseId } from "./routes";
import { CV_DOWNLOAD } from "./site";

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
 * A "document" is a page of text that fits the picture whole (the picture takes the screen's own
 * shape, between `ROOM_SCREEN.minAspect` and 2:1); a
 * "feed" is the posts under each other in a tall picture that scrolls (`ROOM_FEED.aspect`,
 * docs/adr/0015).
 */
export interface ProjectionScreen {
  kind: "document" | "feed";
  /**
   * How the picture is on the wall: thrown by the ceiling projector, or shown on a flat display
   * hung there (the posts room, docs/adr/0018).
   */
  look: "projection" | "display";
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

/** What a room says (Turkish): on arrival, to screen readers, and on its screen button. */
export interface RoomText {
  /** Read out on arrival, after the room's name. */
  entered: string;
  /** For screen readers: the projection is a picture, its text is the page view. */
  textAlternative: string;
  /**
   * The toolbar button that walks to the projection; null: the room has none (the posts room, whose
   * feed is used from wherever the visitor stands).
   */
  goToScreen: string | null;
}

/** A file the room offers in its toolbar (the CV room: the CV as a PDF). */
export interface RoomDownload {
  label: string;
  href: string;
  fileName: string;
}

/**
 * A dialog over the room that holds the page's own content (the contact form, docs/adr/0015): the
 * toolbar button that opens it and the dialog's close button.
 */
export interface RoomPanel {
  openLabel: string;
  closeLabel: string;
}

export interface WalkableRoom {
  id: HouseId;
  /** The look of the room: one of `ROOM_PRESETS`. */
  presetId: RoomId;
  /** Turkish name, read out and shown in the room's toolbar. */
  label: string;
  text: RoomText;
  panel: RoomPanel | null;
  download: RoomDownload | null;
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
const HALF = 2;

/**
 * The yaw (`RoomPose.yawDeg`) that looks from a point of the floor at a place on the back wall:
 * yaw 0 faces +z and positive turns towards +x.
 */
function faceBackWall(from: { x: number; z: number }, at: number): number {
  const backZ = -ROOM_SHELL.depth / HALF;
  return yawFacing({ x: from.x, y: 0, z: from.z }, { x: at, y: 0, z: backZ });
}

/**
 * What every walkable room shares (docs/adr/0014): the visitor appears on the threshold, takes a
 * few steps in, and leaves through the closed door in the middle of the front wall.
 */
const ENTRY: RoomPose = { x: 0, z: 3.4, yawDeg: FACE_BACK_WALL };
const SPAWN_AT = { x: -1, z: 1.6 };
const EXIT: WalkableRoom["exit"] = {
  zone: { minX: -0.9, maxX: 0.9, minZ: 2.7, maxZ: 3.8 },
  approach: { x: 0, z: 3.2, yawDeg: FACE_FRONT },
};
const DOOR: WalkableRoom["door"] = { x: 0, width: 1.1, height: 2.15 };
/** A free spot of the floor in every room (end-to-end tests click it). */
const SAMPLE = { x: -2, z: 1.2 };
/** Where the projector hangs: between two beams, over and behind the visitor on arrival. */
const PROJECTOR_Z = 2;
const PROJECTOR_HEIGHT = 2.5;
/** Close enough to read a projection: the reading spot "go to the projection" walks to. */
const READING_Z = -1.2;

function ceilingProjector(at: number): RoomItem {
  return {
    kind: "projector",
    place: { x: at, z: PROJECTOR_Z, yawDeg: FACE_BACK_WALL },
    height: PROJECTOR_HEIGHT,
    mount: "ceiling",
  };
}

const WALK_HINT =
  "W A S D veya ok tuşlarıyla yürüyebilirsiniz. Odaya tıklayınca fareyle etrafa bakarsınız; Esc imleci serbest bırakır.";

/** Blossom colours of the potted plants the walkable rooms add (the presets have their own). */
const ROOM_BLOOMS = {
  scarlet: "#c8302a",
  gold: "#f6c445",
  cream: "#f4ede0",
  ember: "#e8741f",
} as const;

/**
 * Homely things for the bare left side of a walkable room (stage 11): a big potted plant in both
 * left corners, a standing lantern by the left wall, and a wall lantern and a painting on it.
 * Everything keeps clear of the threshold, the spawn point, the sample spot, the reading spot in
 * front of the projection and the walk to the door.
 */
function cozyLeftSide(
  blooms: readonly [string, string],
  painting: number,
  { backCorner = true }: { backCorner?: boolean } = {},
): RoomItem[] {
  // The back corner's plant would stand in front of a display that covers the back wall's left half.
  const back: RoomItem[] = backCorner
    ? [
        {
          kind: "plant",
          place: { x: -4.05, z: -3.5, yawDeg: 30 },
          y: 0,
          scale: 0.8,
          bloom: blooms[1],
        },
      ]
    : [];
  return [
    { kind: "plant", place: { x: -4.0, z: 3.35, yawDeg: 0 }, y: 0, scale: 0.95, bloom: blooms[0] },
    ...back,
    { kind: "floorLantern", place: { x: -4.05, z: -0.4, yawDeg: 0 } },
    { kind: "wallLantern", place: { wall: "left", at: 1.7 }, y: 2.0 },
    {
      kind: "frame",
      place: { wall: "left", at: -1.9 },
      y: 1.85,
      width: 0.75,
      height: 0.95,
      painting,
    },
  ];
}

/** The document walls: centred on the left half of the back wall, 2:1 like their picture. */
const DOCUMENT_AT = -2.3;
const DOCUMENT_Y = 1.675;
/**
 * The CV's wall: the whole bare left half of the back wall, from just above the skirting (0.35 m)
 * to just under the top rail (2.75 m), clear of the desk and the window on the right. Its picture
 * takes this shape (1.75:1), taller than the other documents', so the CV is drawn larger.
 */
const CV_DOCUMENT = { at: -2.15, y: 1.55, width: 4.2, height: 2.4 } as const;
/** The About and Contact pages say less than the CV: a smaller picture is as easy to read. */
const SHORT_DOCUMENT = { width: 3.4, height: 1.7 } as const;

/**
 * The posts' feed: a wide display (its picture is `ROOM_FEED.aspect`, 4.0 / 2.28) over most of the
 * bare left half of the back wall; with its frame it stays clear of the skirting and the top rail.
 */
const FEED_AT = -2.2;
const FEED = { y: 1.55, width: 4.0, height: 2.28 } as const;

export const INTERIOR_ROOMS: Partial<Record<HouseId, WalkableRoom>> = {
  cv: {
    id: "cv",
    presetId: "cv",
    label: "CV Odası",
    text: {
      entered: `içindesiniz. CV duvara yansıtılıyor; metin hâli için Sayfa görünümü düğmesini kullanın. ${WALK_HINT}`,
      textAlternative: "Duvardaki CV'nin metin hâli Sayfa görünümündedir.",
      goToScreen: "Projeksiyona git",
    },
    panel: null,
    // The room shows the CV on the wall but not the page: the PDF is offered in the toolbar.
    download: { label: "CV'yi İndir", ...CV_DOWNLOAD },
    entry: ENTRY,
    // A few steps in, turned to the projection: the CV is on the screen as soon as the room is.
    spawn: { ...SPAWN_AT, yawDeg: faceBackWall(SPAWN_AT, CV_DOCUMENT.at) },
    exit: EXIT,
    door: DOOR,
    // The whole left half of the back wall, from just above the skirting to just under the top
    // rail; its picture takes the screen's own shape.
    screen: {
      kind: "document",
      look: "projection",
      wall: "back",
      ...CV_DOCUMENT,
      // Close enough to read: the picture fills most of a desktop window from here.
      approach: { x: CV_DOCUMENT.at, z: READING_Z, yawDeg: FACE_BACK_WALL },
    },
    sample: SAMPLE,
    portals: [],
    // The two dim paintings make way for the projection; the desk is replaced by one with a laptop.
    removeItems: [
      { kind: "frame", wall: "back", at: -3.3 },
      { kind: "frame", wall: "back", at: -1.15 },
      { kind: "model", wall: "back", at: 1.5 },
    ],
    // What the room is about, from the owner's CV: the projector that throws it on the wall; a
    // laptop for the software skills; a model ship (on the bookshelf, in the preset) for the
    // shipyard internship; books and a banner for the interest in history; and a reading corner
    // (armchair, side table, standing lantern) on the left wall. Nothing stands in front of the
    // projection, which reaches down to the skirting.
    extraItems: [
      ceilingProjector(CV_DOCUMENT.at),
      {
        kind: "model",
        id: "metal-office-desk",
        place: { wall: "back", at: 1.5 },
        y: 0,
        role: "desk",
        things: [
          { thing: "lantern", u: -0.36, v: -0.2 },
          { thing: "laptop", u: 0.02, v: -0.05, yawDeg: 0 },
          { thing: "mug", u: 0.36, v: 0.12 },
          { thing: "papers", u: -0.3, v: 0.22, yawDeg: 12 },
        ],
      },
      {
        kind: "model",
        id: "wooden-bookshelf-worn",
        tint: BOOKSHELF_TINT,
        place: { wall: "left", at: 2.4 },
        y: 0,
        role: "shelf",
        books: true,
      },
      {
        kind: "model",
        id: "green-chair-01",
        place: { wall: "left", at: -0.1 },
        y: 0,
        role: "seat",
      },
      {
        kind: "model",
        id: "classic-nightstand-01",
        place: { wall: "left", at: -1.0 },
        y: 0,
        role: "table",
      },
      { kind: "floorLantern", place: { x: -4.05, z: -1.6, yawDeg: 0 } },
      { kind: "banner", place: { wall: "left", at: -0.5 }, y: 1.9, width: 0.6, height: 1.6 },
    ],
  },
  about: {
    id: "about",
    presetId: "about",
    label: "Hakkımda Odası",
    text: {
      entered: `içindesiniz. Hakkımda yazısı duvara yansıtılıyor; metin hâli için Sayfa görünümü düğmesini kullanın. ${WALK_HINT}`,
      textAlternative: "Duvardaki Hakkımda yazısının metin hâli Sayfa görünümündedir.",
      goToScreen: "Projeksiyona git",
    },
    panel: null,
    download: null,
    entry: ENTRY,
    spawn: { ...SPAWN_AT, yawDeg: faceBackWall(SPAWN_AT, DOCUMENT_AT) },
    exit: EXIT,
    door: DOOR,
    screen: {
      kind: "document",
      look: "projection",
      wall: "back",
      at: DOCUMENT_AT,
      y: DOCUMENT_Y,
      ...SHORT_DOCUMENT,
      approach: { x: DOCUMENT_AT, z: READING_Z, yawDeg: FACE_BACK_WALL },
    },
    sample: SAMPLE,
    portals: [],
    // The two dim paintings and the faded banner make way for the projection.
    removeItems: [
      { kind: "frame", wall: "back", at: -3.35 },
      { kind: "frame", wall: "back", at: -1.2 },
      { kind: "banner", wall: "back", at: -0.5 },
    ],
    extraItems: [
      ceilingProjector(DOCUMENT_AT),
      ...cozyLeftSide([ROOM_BLOOMS.scarlet, ROOM_BLOOMS.ember], 0),
    ],
  },
  posts: {
    id: "posts",
    presetId: "posts",
    label: "Paylaşımlar Odası",
    text: {
      entered: `içindesiniz. Paylaşımlar duvardaki ekranda alt alta bir akış olarak gösteriliyor. Page Up ve Page Down tuşlarıyla akışta gezinebilir, Enter ile seçili paylaşımı açabilirsiniz. ${WALK_HINT}`,
      textAlternative:
        "Duvardaki akışın metin hâli, paylaşımların listesiyle, Sayfa görünümündedir.",
      // The feed is scrolled and opened from wherever the visitor stands: no walk to it.
      goToScreen: null,
    },
    panel: null,
    download: null,
    entry: ENTRY,
    spawn: { ...SPAWN_AT, yawDeg: faceBackWall(SPAWN_AT, FEED_AT) },
    exit: EXIT,
    door: DOOR,
    // A wide display on the bare left of the back wall, clear of the photo board on the right.
    screen: {
      kind: "feed",
      look: "display",
      wall: "back",
      at: FEED_AT,
      ...FEED,
      approach: { x: FEED_AT, z: READING_Z, yawDeg: FACE_BACK_WALL },
    },
    sample: SAMPLE,
    portals: [],
    // The faded banner and the dim painting make way for the feed.
    removeItems: [
      { kind: "banner", wall: "back", at: -3.4 },
      { kind: "frame", wall: "back", at: -1.15 },
    ],
    // No projector: the feed is on a display of its own (docs/adr/0018).
    // The lounge chair and its ottoman face the feed, a side table beside them; a ship's wheel on
    // the left wall. Nothing stands where the visitor reads (the reading spot, the sample spot).
    extraItems: [
      ...cozyLeftSide([ROOM_BLOOMS.gold, ROOM_BLOOMS.cream], 1, { backCorner: false }),
      {
        kind: "model",
        id: "mid-century-lounge-chair",
        place: { x: -3.2, z: 0.1, yawDeg: 180 },
        y: 0,
        role: "seat",
      },
      {
        kind: "model",
        id: "chinese-stool",
        place: { x: -3.2, z: -1.1, yawDeg: 180 },
        y: 0,
        role: "table",
      },
      {
        kind: "model",
        id: "round-wooden-table-02",
        place: { x: -2.25, z: 0.05, yawDeg: 0 },
        y: 0,
        role: "table",
      },
      { kind: "shipWheel", place: { wall: "left", at: -3.0 }, y: 1.9, radius: 0.42 },
    ],
  },
  contact: {
    id: "contact",
    presetId: "contact",
    label: "İletişim Odası",
    text: {
      entered: `içindesiniz. Duvarda bir iletişim notu yansıtılıyor; bana yazmak için Mesaj yaz düğmesini kullanın. ${WALK_HINT}`,
      textAlternative:
        "Duvardaki notun metni ve iletişim formu Mesaj yaz düğmesiyle açılan penceredir.",
      goToScreen: "Projeksiyona git",
    },
    panel: { openLabel: "Mesaj yaz", closeLabel: "Formu kapat" },
    download: null,
    entry: ENTRY,
    spawn: { ...SPAWN_AT, yawDeg: faceBackWall(SPAWN_AT, DOCUMENT_AT) },
    exit: EXIT,
    door: DOOR,
    screen: {
      kind: "document",
      look: "projection",
      wall: "back",
      at: DOCUMENT_AT,
      y: DOCUMENT_Y,
      ...SHORT_DOCUMENT,
      approach: { x: DOCUMENT_AT, z: READING_Z, yawDeg: FACE_BACK_WALL },
    },
    sample: SAMPLE,
    portals: [],
    // The two dim paintings make way for the projection.
    removeItems: [
      { kind: "frame", wall: "back", at: -3.3 },
      { kind: "frame", wall: "back", at: -1.2 },
    ],
    // A coat stand by the door, like a hall.
    extraItems: [
      ceilingProjector(DOCUMENT_AT),
      ...cozyLeftSide([ROOM_BLOOMS.ember, ROOM_BLOOMS.scarlet], 2),
      { kind: "coatStand", place: { x: -1.75, z: 3.4, yawDeg: 0 } },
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
 * The first-person view of a room (docs/adr/0014, docs/adr/0017): the camera is the visitor's eyes.
 * W A S D (or the arrow keys) walk; a click locks the mouse to the room and it then looks around
 * like in a game (a drag looks where the lock is refused, and on a touch screen); a walk along a
 * route (a tap, a toolbar button) turns the view the way it goes.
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
  /**
   * Turn per pixel: dragged with a mouse or a finger (a finger covers less of the room per pixel),
   * and moved with the pointer locked (raw mouse counts, finer). One locked event may turn at most
   * `maxLockedMovePx` pixels' worth (some browsers report one leap when the lock begins).
   */
  look: {
    mouseRadPerPx: 0.0042,
    touchRadPerPx: 0.0065,
    lockedRadPerPx: 0.0024,
    maxLockedMovePx: 250,
  },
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

/**
 * The real view out of a walkable room's window (docs/adr/0017): the square is drawn once into a
 * cube map from just outside the house's wall behind the window, at the window's height, when the
 * room opens (and again when the square gets a new environment); the glass shows it along the line
 * of sight. Cube edge per tier (packed float, four bytes a pixel, no mip maps) and, on a device that
 * cannot draw into that format, the smaller edge of the half-float or byte faces; how far outside
 * the wall and how much higher than the window the camera stands, its near and far planes, and how
 * bright the view is (the room's exposure differs from the square's).
 */
export const ROOM_WINDOW_VIEW = {
  size: { low: 512, medium: 608, high: 608 },
  fallbackSize: { low: 256, medium: 384, high: 384 },
  outsideM: 1.8,
  liftM: 0,
  nearM: 0.2,
  farM: 900,
  /** The glass is cut into this many rows and columns (the view is worked out per vertex). */
  paneSegments: 8,
  gain: 1,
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
  /**
   * The room is drawn for the first time when its shaders are ready, or after this long: well before
   * `readyTimeoutMs`, so a slow compile alone never sends the visitor to the 2D page.
   */
  compileHoldMs: 3000,
  /** A room that is not ready after this long gives way to the 2D page. */
  readyTimeoutMs: 6000,
} as const;

/** Turkish strings of a walkable room (its toolbar and what is read out). */
export const ROOM_TEXT = {
  toolbarLabel: "Oda kontrolleri",
  leave: "Dışarı çık",
  pageView: "Sayfa görünümü",
  walkRoom: "Odayı gez",
  hint: "Yürümek için W A S D veya ok tuşları; bakmak için odaya tıklayıp fareyi oynatın.",
  /** Over the room while the mouse is free (it locks on a click), and while it is locked. */
  lookPrompt: "Fareyle etrafa bakmak için odaya tıklayın",
  lockedPrompt: "Esc: imleci serbest bırak",
  touchHint: "Bakmak için sürükleyin; yürümek için zemine dokunun.",
  /** Added to the hint in a room whose wall shows the feed. */
  feedHint:
    "Akışı ekranın üstünde tekerlekle ya da Page Up / Page Down ile kaydırın; açmak için tıklayın ya da Enter'a basın.",
  feedTouchHint: "Akışı ekranın üstünde yukarı aşağı sürükleyin; açmak için paylaşıma dokunun.",
  enterKey: "Enter",
  announce: {
    atExit: "Kapının önündesiniz. Enter ile dışarı çıkabilirsiniz.",
    leaving: "Dışarı çıkılıyor.",
    /** The post the feed has come to (its place in the feed and its title). */
    feedItem: (position: number, count: number, title: string) =>
      `Paylaşım ${position}/${count}: ${title}`,
    panelOpened: "Form açıldı.",
    panelClosed: "Form kapandı.",
  },
} as const;
