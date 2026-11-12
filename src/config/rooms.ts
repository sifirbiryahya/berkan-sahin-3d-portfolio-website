import type { Vec3 } from "@/lib/geometry";

import type { HouseId } from "./routes";

/**
 * The four interior rooms (docs/design/02-05) as data: the shell, the dimensions and colours of the
 * props, and one preset per room (what stands where, the camera, the light). Plain data: metres,
 * degrees and sRGB hex strings. `src/three/builders/createRoom.ts` builds a room from a preset; the
 * offline render (scripts/render-interiors.mjs) turns it into the page backgrounds.
 *
 * Frame: x runs right, y up and +z towards the camera; the room spans x in [-width/2, width/2] and
 * z in [-depth/2, depth/2]; the wall at z = depth/2 is left out (the camera stands there). The page
 * lays a text panel over the LEFT part of every image, so props live in the right half
 * (`ROOM_RENDER.calmFraction`); `roomLayout.test.ts` checks it by projecting every prop.
 */

export type RoomId = HouseId;
export type Wall = "back" | "left" | "right";

/** Along a wall: `at` is x on the back wall and z on the side walls. */
export interface WallPlace {
  wall: Wall;
  at: number;
}
/** Free on the floor: `yawDeg` 0 faces +z (the camera), positive turns towards +x. */
export interface FloorPlace {
  x: number;
  z: number;
  yawDeg: number;
}
export type Place = WallPlace | FloorPlace;

/** Small things standing on a desk: `u`/`v` are shares of the desktop (-0.5..0.5; v < 0 is the back). */
export type DeskThing =
  | { thing: "lantern"; u: number; v: number }
  | { thing: "books"; u: number; v: number; count: number; yawDeg: number }
  | { thing: "openBook"; u: number; v: number; yawDeg: number }
  | { thing: "inkwell"; u: number; v: number }
  | { thing: "papers"; u: number; v: number; yawDeg: number }
  | { thing: "letters"; u: number; v: number; yawDeg: number; count: number }
  | { thing: "plant"; u: number; v: number; bloom: string }
  | { thing: "mug"; u: number; v: number }
  /** An open laptop; `yawDeg` 0 turns its screen towards the front of the desk. */
  | { thing: "laptop"; u: number; v: number; yawDeg: number };

export type RoomItem =
  | {
      kind: "window";
      place: WallPlace;
      width: number;
      height: number;
      sill: number;
      curtains: boolean;
      /** Pots of flowers on the sill. */
      plants: readonly string[];
    }
  | { kind: "desk"; place: Place; width: number; things: readonly DeskThing[] }
  | { kind: "chair"; place: Place; style: "stool" | "armchair"; cushion: string }
  | { kind: "bookcase"; place: Place; width: number; height: number; shelves: number; seed: number }
  | { kind: "chest"; place: Place; y: number; width: number }
  | { kind: "rug"; place: FloorPlace; width: number; depth: number }
  | { kind: "globe"; place: FloorPlace }
  | { kind: "polaroid"; place: WallPlace; y: number; width: number }
  | {
      kind: "banner";
      place: WallPlace;
      y: number;
      width: number;
      height: number;
      /** A faded banner for the calm side of the picture: low contrast. */
      dim?: boolean;
    }
  | {
      kind: "frame";
      place: WallPlace;
      y: number;
      width: number;
      height: number;
      /** Which of the dim paintings (`ROOM_PROPS.frame.paintings`). */
      painting: number;
    }
  | {
      kind: "photoBoard";
      place: WallPlace;
      y: number;
      width: number;
      height: number;
      photos: number;
      seed: number;
    }
  | {
      kind: "photoString";
      place: WallPlace;
      /** Along-wall coordinates of the two ends and the height of both ends. */
      from: number;
      to: number;
      y: number;
      sag: number;
      photos: number;
      seed: number;
    }
  | { kind: "mailbox"; place: WallPlace; y: number }
  | { kind: "wallLantern"; place: WallPlace; y: number }
  | { kind: "floorLantern"; place: Place }
  | { kind: "plant"; place: Place; y: number; scale: number; bloom: string }
  | { kind: "letterBasket"; place: FloorPlace }
  | { kind: "barrel" | "crate" | "stack" | "sack"; place: FloorPlace; scale: number }
  /**
   * The casing of a projection screen (roller, board, bottom bar) around a picture of `width` x
   * `height` centred at `y`. The lit picture itself is drawn by the walkable room (docs/adr/0013).
   */
  | { kind: "screenCase"; place: WallPlace; y: number; width: number; height: number }
  /**
   * A projector; `height` is where its lens is. It throws towards its own +z. On the floor it
   * stands on a pole; from the ceiling it hangs on a rod and takes no room on the floor.
   */
  | { kind: "projector"; place: FloorPlace; height: number; mount?: "floor" | "ceiling" }
  /** A ship's wheel hung on a wall. */
  | { kind: "shipWheel"; place: WallPlace; y: number; radius: number }
  /** A model sailing ship on a stand; `y` lifts it onto a piece of furniture. */
  | { kind: "shipModel"; place: FloorPlace; y: number; length: number };

export type RoomItemKind = RoomItem["kind"];

export interface RoomCamera {
  position: Vec3;
  target: Vec3;
  /** Vertical field of view. */
  fovDeg: number;
}

export interface RoomLighting {
  exposure: number;
  /** Cool sky above, warm bounce from the floor. */
  hemisphere: { sky: string; ground: string; intensity: number };
  /** The light that comes in through the first window (a shadow-casting directional light). */
  sun: { color: string; intensity: number; azimuthDeg: number; elevationDeg: number };
  /** Every lantern and candle ("anchor:lamp") gets a point light with these values. */
  lamp: { color: string; intensity: number; distance: number; decay: number };
  /** How many lamps (the first ones) cast shadows. */
  shadowLamps: number;
  /** Extra weak cool light inside the window, so the daylight reaches the unlit corners. */
  windowFill: { color: string; intensity: number; distance: number };
}

export interface RoomPreset {
  id: RoomId;
  seed: number;
  camera: RoomCamera;
  lighting: RoomLighting;
  items: readonly RoomItem[];
  /** The sea outside: sky colours and what floats on it. */
  view: { sky: readonly [string, string, string]; sea: readonly [string, string]; sun: string };
}

/** The shell shared by the four rooms. */
export const ROOM_SHELL = {
  width: 9,
  depth: 8,
  height: 3.1,
  wallThickness: 0.3,
  /** Panelled lower wall. */
  wainscot: { height: 1.05, proud: 0.04, capHeight: 0.07, capProud: 0.07 },
  skirting: { height: 0.14, proud: 0.07 },
  /** Vertical timber posts on the walls; `margin` keeps them off the window frames. */
  post: { size: 0.22, proud: 0.12, spacing: 2.3, margin: 0.35 },
  /** Horizontal timber under the ceiling. */
  topRail: { height: 0.3, proud: 0.14 },
  ceiling: { beamSpacing: 1.45, beamWidth: 0.24, beamHeight: 0.3 },
  /** Baked occlusion: radius (m) and strength of the darkening in the creases. */
  ao: {
    floor: { radius: 1.5, strength: 0.6 },
    wallFoot: { radius: 1.2, strength: 0.5 },
    wallCeiling: { radius: 2.1, strength: 0.72 },
    wallCorner: { radius: 1.4, strength: 0.5 },
    ceiling: { radius: 1.1, strength: 0.4 },
    /** Where along a falloff the grid gets a vertex (shares of the radius). */
    steps: [0.33, 0.66],
  },
  /** Slow value variation of the plaster (fractal noise over the wall): the share it may change a colour by. */
  tone: { amplitude: 0.45, scale: 0.6, octaves: 3, persistence: 0.5, step: 0.5, seed: 17 },
  /**
   * The lamps are on the right, so the light of the far end of the room is baked as a fall-off:
   * the back wall gets darker (down to `dark`) from `to` towards `from` (metres along the wall
   * from its left corner) and the left wall is all `dark`. This keeps the side under the text calm.
   */
  calm: { dark: 0.5, from: 3.2, to: 5.6 },
  /**
   * The front wall of a walkable room (docs/adr/0014; the offline pictures look in through where it
   * would be) and the closed door in it: a timber frame around the opening and a leaf of planks.
   */
  frontDoor: {
    trimWidth: 0.12,
    /** Prouder than the skirting and the wainscot cap, which butt against it. */
    trimProud: 0.08,
    /** How far the frame reaches over the edge of the leaf. */
    trimLap: 0.015,
    leafDepth: 0.08,
    planks: 5,
    handle: { width: 0.04, height: 0.2, proud: 0.07, inset: 0.14, y: 1.02 },
    colors: { trim: "#7c4c2c", leaf: "#8a5230", leafAlt: "#7a4727", handle: "#e3b04b" },
  },
  colors: {
    floor: "#e6b27a",
    plaster: "#9a7549",
    wainscot: "#b9784a",
    wainscotCap: "#8f5833",
    skirting: "#6e4328",
    post: "#9a6038",
    topRail: "#7c4c2c",
    ceiling: "#9a6a44",
    beam: "#ae7446",
  },
} as const;

export const ROOM_PROPS = {
  desk: {
    depth: 0.95,
    height: 0.82,
    top: 0.07,
    legSize: 0.1,
    pedestalWidth: 0.6,
    drawers: 3,
    drawerGap: 0.03,
    wood: "#b9763f",
    topWood: "#c98a50",
    drawer: "#9a5e31",
    knob: "#e3b04b",
    modestyInset: 0.08,
  },
  chair: {
    stool: { radius: 0.24, height: 0.46, seat: 0.06, leg: 0.05, wood: "#a8683a" },
    armchair: {
      width: 0.95,
      depth: 0.85,
      seatHeight: 0.42,
      seatThickness: 0.2,
      backHeight: 0.95,
      backTiltDeg: 12,
      arm: { width: 0.16, height: 0.3 },
      legSize: 0.08,
      wood: "#8a5230",
      cushionThickness: 0.14,
    },
  },
  bookcase: {
    depth: 0.42,
    board: 0.05,
    side: 0.07,
    back: 0.03,
    plinth: 0.13,
    cornice: { height: 0.1, proud: 0.05 },
    wood: "#a8683a",
    woodDark: "#7a4727",
    inside: "#4a2c19",
    /** Free height above the topmost shelf board is not used; shelves split the height evenly. */
    bookDepthShare: 0.78,
    books: {
      minWidth: 0.035,
      maxWidth: 0.075,
      minHeight: 0.2,
      maxHeight: 0.34,
      gapChance: 0.07,
      maxTiltDeg: 14,
      tiltChance: 0.1,
      lift: 0.004,
      colors: [
        "#a8322b",
        "#2f5d8a",
        "#d9a441",
        "#3d7a56",
        "#6b3f78",
        "#c9783a",
        "#e8d9b8",
        "#2c3e5a",
        "#8c2f3f",
        "#4b8a8a",
      ],
    },
    jars: {
      radius: 0.07,
      height: 0.17,
      colors: ["#6fb3c4", "#d6894a", "#8fbf6d"],
      cork: "#c9a468",
    },
    trinketChance: 0.35,
  },
  chest: {
    depth: 0.58,
    bodyHeight: 0.38,
    lidRise: 0.17,
    wood: "#a8683a",
    lid: "#b4733e",
    band: "#33271f",
    lock: "#e3b04b",
    bandWidth: 0.07,
    bandInset: 0.14,
  },
  rug: {
    height: 0.012,
    liftStep: 0.004,
    /** Border bands from the outside in: share of the half-size taken by each band, colour. */
    bands: [
      { inset: 0, color: "#43252a" },
      { inset: 0.07, color: "#8a7a5c" },
      { inset: 0.11, color: "#2c3328" },
      { inset: 0.2, color: "#633729" },
      { inset: 0.3, color: "#6e5629" },
      { inset: 0.36, color: "#33362a" },
    ],
    /** The medallion in the middle: an octagon (share of the short side) with a smaller one inside. */
    medallion: { share: 0.34, color: "#6e5629", inner: "#2c3328", innerShare: 0.6, segments: 8 },
    fringe: { length: 0.1, width: 0.02, gap: 0.06, color: "#e8d3a6" },
  },
  globe: {
    baseRadius: 0.42,
    baseHeight: 0.07,
    columnRadius: 0.03,
    columnHeight: 0.62,
    radius: 0.34,
    tiltDeg: 23,
    ringRadius: 0.4,
    ringTube: 0.014,
    legSpread: 0.3,
    legRadius: 0.025,
    wood: "#8a5230",
    brass: "#e3b04b",
    ocean: "#3b86c4",
    land: "#6fae55",
    landHigh: "#b89a5a",
    noiseScale: 2.6,
    landThreshold: 0.52,
    detail: 2,
    seed: 5,
  },
  polaroid: {
    depth: 0.05,
    border: 0.06,
    bottomBorder: 0.16,
    aspect: 1.2,
    tiltDeg: -6,
    frame: "#8a5230",
    card: "#f6efe0",
    sky: ["#3d78c9", "#f0a35a"],
    sea: "#2d7fae",
    hills: "#2b5a6e",
    sun: "#ffe08a",
    figure: "#1d2b4a",
    pack: "#9a5b2c",
    rope: "#d9b87a",
  },
  banner: {
    depth: 0.05,
    rodRadius: 0.035,
    cloth: "#3b5590",
    trim: "#d6a64a",
    trimWidth: 0.05,
    emblem: "#e3c27a",
    tail: 0.28,
    /** The faded kind on the calm side. */
    dim: { cloth: "#4a2c30", trim: "#6a5230", emblem: "#7a6440" },
  },
  /** Dim framed paintings for the calm wall: dark, low contrast, never brighter than the plaster. */
  frame: {
    depth: 0.05,
    border: 0.07,
    wood: "#4e301c",
    paintings: [
      { sky: "#2c3948", ground: "#222b29", sea: "#202f35", sun: "#6a5c3e" },
      { sky: "#43362a", ground: "#2a2824", sea: "#2e2e2a", sun: "#74603c" },
    ],
    skyShare: 0.55,
    sunShare: 0.12,
  },
  photoBoard: {
    depth: 0.06,
    frame: 0.09,
    frameColor: "#7a4727",
    cork: "#b98a52",
    pin: "#d63b2f",
    photo: { minWidth: 0.2, maxWidth: 0.34, aspect: 0.82, maxTiltDeg: 9, margin: 0.05 },
    attempts: 40,
    paletteSkies: ["#4a8fd6", "#f2a65a", "#7a5fc8", "#5ec2b5", "#e9788a"],
    paletteGrounds: ["#3d7a4a", "#2d5f8a", "#6b4a30", "#a85a3c", "#2a3f6b"],
    card: "#f6efe0",
  },
  photoString: {
    depth: 0.06,
    /** The cord stands this far off the wall on long nails, in front of a board behind it. */
    lift: 0.1,
    cord: 0.012,
    cordColor: "#4a3020",
    segments: 18,
    photo: { width: 0.3, aspect: 0.82, maxTiltDeg: 8 },
    peg: "#d9a441",
    nail: "#2c2018",
  },
  mailbox: {
    width: 0.46,
    height: 0.5,
    depth: 0.22,
    body: "#b6482f",
    trim: "#6e2a1c",
    slot: "#1d120c",
    flag: "#e8c24a",
    paper: "#f6efe0",
    seal: "#c0392b",
    roofRise: 0.14,
    roofOverhang: 0.04,
  },
  wallLantern: { depth: 0.55, light: 0.3 },
  floorLantern: { depth: 0.4, scale: 0.55 },
  tableLantern: { scale: 0.42, base: "#e3b04b", footHeight: 0.03, footScale: 1.3 },
  /** Plants: foliage and blossoms are darkened by these shares so the bloom does not pick them up. */
  plant: { depth: 0.6, potScale: 1, foliageGain: 0.42, blossomGain: 0.8, windowMargin: 0.28 },
  letterBasket: {
    radiusTop: 0.3,
    radiusBottom: 0.23,
    height: 0.34,
    segments: 10,
    wood: "#c9964f",
    rim: "#8a5a2c",
    paper: "#f6efe0",
    seal: "#c0392b",
    letters: 7,
  },
  letter: { width: 0.2, depth: 0.14, thickness: 0.006 },
  desktop: {
    inkwell: { radius: 0.045, height: 0.07, color: "#1f2a3a", quill: "#f6efe0" },
    book: { width: 0.2, depth: 0.28, thickness: 0.035 },
    openBook: { width: 0.34, depth: 0.24, thickness: 0.03, page: "#f2e6c8", cover: "#7a2f2a" },
    papers: { width: 0.24, depth: 0.32, thickness: 0.012, color: "#f1e4c4" },
    mug: { radius: 0.045, height: 0.09, color: "#e8d3a6" },
  },
  /** The casing of a projection screen: a dark board behind the picture, a roller above, a bar below. */
  screenCase: {
    depth: 0.16,
    /** The board shows this much around the picture. */
    border: 0.07,
    rollerRadius: 0.07,
    rollerOverhang: 0.12,
    rollerSegments: 10,
    barHeight: 0.05,
    barOverhang: 0.04,
    capLength: 0.05,
    board: "#1c1410",
    roller: "#3b2a1c",
    cap: "#e3b04b",
  },
  /** A projector on a pole stand, or hung from the ceiling on a rod with a plate. */
  projector: {
    footprint: 0.5,
    ceilingPlate: { radius: 0.09, height: 0.03 },
    baseRadius: 0.22,
    baseHeight: 0.04,
    poleRadius: 0.028,
    segments: 8,
    body: { width: 0.36, height: 0.16, depth: 0.32 },
    lens: { radius: 0.055, length: 0.07 },
    trimHeight: 0.02,
    stand: "#3b2a1c",
    housing: "#2b2f36",
    trim: "#e3b04b",
    /** The lens glows (it is drawn with the unlit glass material). */
    lensColor: "#cfeaff",
  },
  shipWheel: {
    depth: 0.09,
    rimWidth: 0.07,
    rimSegments: 16,
    /** Spokes through the hub (each one is two handles). */
    bars: 4,
    spokeWidth: 0.045,
    /** How far the handles reach beyond the rim. */
    handle: 0.14,
    hubRadius: 0.09,
    hubSegments: 10,
    wood: "#8a5230",
    woodDark: "#6a3d22",
    brass: "#e3b04b",
  },
  /** A model ship: sizes are shares of its length. */
  shipModel: {
    hullLength: 0.78,
    beam: 0.2,
    hullHeight: 0.11,
    bow: 0.14,
    standLength: 0.45,
    standHeight: 0.05,
    mastRadius: 0.012,
    mastSegments: 6,
    masts: [
      { x: 0.12, height: 0.62 },
      { x: -0.2, height: 0.5 },
    ],
    /** A sail hangs from this share of its mast down to the other, this wide. */
    sail: { top: 0.94, bottom: 0.2, width: 0.26 },
    hull: "#5a3a28",
    deck: "#b98a52",
    sailColor: "#f4ead2",
    stand: "#3b2a1c",
  },
  laptop: {
    width: 0.36,
    depth: 0.25,
    thickness: 0.02,
    /** The screen leans back by this much from upright. */
    tiltDeg: 16,
    bezel: 0.018,
    keysShare: 0.55,
    body: "#2b2f36",
    keys: "#15181d",
    /** The screen glows (it is drawn with the unlit glass material). */
    glow: "#8fd0ff",
  },
  /** Crates, barrels and sacks come from `createClutter`; this is only how far they stand apart. */
  clutterDepth: 1.1,
  /** Footprints that are only a sketch of the real shape (width x depth, metres). */
  footprint: {
    barrel: { width: 0.75, depth: 0.75 },
    crate: { width: 0.9, depth: 0.9 },
    stack: { width: 1.6, depth: 0.9 },
    sack: { width: 0.8, depth: 0.6 },
    globe: { width: 0.9, depth: 0.9 },
    plant: { width: 0.7, depth: 0.7 },
    letterBasket: { width: 0.6, depth: 0.6 },
    floorLantern: { width: 0.4, depth: 0.4 },
  },
} as const;

/** The window: frame, mullions, sill and curtains, and the sea behind the glass. */
export const ROOM_WINDOW = {
  frameWidth: 0.1,
  frameDepth: 0.2,
  mullion: 0.05,
  sill: { height: 0.07, depth: 0.28, overhang: 0.12 },
  frameColor: "#7a4727",
  /** Panes: columns x rows between the mullions. */
  panes: { columns: 2, rows: 2 },
  curtain: {
    width: 0.38,
    depth: 0.14,
    colors: ["#1f3a3f", "#2c4d4c"],
    overhang: 0.14,
    gather: 0.5,
  },
  /**
   * The view is a painted scene on a plane this far behind the wall (parallax without a real world).
   * Sizes are shares of what the camera can see through the window (its width and height at that
   * distance); `x` is -1 (left edge) to 1 (right edge) of it.
   */
  view: {
    distance: 9,
    /** Where the horizon runs in the window: share of its height above the sill. */
    horizonShare: 0.34,
    /** Metres of painted scene around what is visible (the camera moves a little). */
    bleed: 1.5,
    /**
     * In a room the visitor walks in (seen from above) the scene hangs just outside the wall and
     * hardly reaches beyond the window, so nothing of it shows over the wall.
     */
    close: { distance: 0.4, bleed: 0.1 },
    columns: 24,
    skyRows: 8,
    seaRows: 4,
    /** The sun glow: position (x share, height above the horizon as a share of the visible height). */
    sun: { x: 0.5, y: 0.5, radius: 0.045, halo: 0.5, haloStrength: 0.9 },
    glitter: { width: 0.14, strength: 0.7 },
    hills: [
      { x: -0.75, width: 0.9, height: 0.2, color: "#6d90b0" },
      { x: 0.6, width: 1.2, height: 0.3, color: "#4f7898" },
      { x: 0.1, width: 0.6, height: 0.12, color: "#7ea2bd" },
    ],
    cliff: {
      x: -0.6,
      width: 0.55,
      height: 0.22,
      rock: "#c98a52",
      roof: "#c0452d",
      wall: "#f4e4c4",
      houses: 4,
    },
    boat: { x: 0.0, y: 0.1, size: 0.16, hull: "#5a3a28", sail: "#fbf2dc", sail2: "#f0c9a0" },
  },
} as const;

export const ROOM_RENDER = {
  width: 2400,
  height: 1350,
  /** Share of the frame width (from the left) that must stay calm: the text panel sits there. */
  calmFraction: 0.45,
  background: "#150d09",
  multisampling: 4,
  camera: { near: 0.1, far: 80 },
  shadow: {
    sunMap: 4096,
    /** Half-width of the orthographic frustum of the window light (metres). */
    sunSpan: 7,
    /** How far outside the window the sun stands (metres) and how deep its frustum reaches. */
    sunDistance: 14,
    sunDepth: 40,
    lampMap: 1024,
    lampNear: 0.05,
    /** How far inside the window the cool fill light stands (metres). */
    fillOffset: 0.4,
    bias: -0.0004,
    normalBias: 0.03,
  },
  bloom: {
    intensity: 0.7,
    luminanceThreshold: 1,
    luminanceSmoothing: 0.25,
    radius: 0.7,
    levels: 6,
  },
  vignette: { offset: 0.35, darkness: 0.5 },
  /**
   * Extra multiplier on the glowing glass colour (on top of the room's exposure). 1 adds no boost
   * beyond the exposure, unlike the live PostFX gain; raise it to make the window bloom more.
   */
  glassGain: 1,
  /** Film grain (an overlay of noise): breaks up banding in the dark half. */
  grain: 0.05,
  anisotropy: 8,
  /** Rooms are checked against the page backdrop's aspect. */
  aspect: 16 / 9,
} as const;

const BLOOMS = ["#e8527a", "#f6c445", "#f4ede0", "#ff8a3d", "#a58be0"] as const;

/** The camera most rooms share: close to the front, looking a little left of the props. */
const EYE_Y = 1.45;
const LOOK_Y = 1.2;
const FOV_DEG = 46;

export const ROOM_PRESETS: Record<RoomId, RoomPreset> = {
  about: {
    id: "about",
    seed: 101,
    camera: {
      position: { x: -1.2, y: EYE_Y, z: 3.2 },
      target: { x: 0.2, y: LOOK_Y, z: -3.4 },
      fovDeg: FOV_DEG,
    },
    lighting: {
      exposure: 1.2,
      hemisphere: { sky: "#9ec0ee", ground: "#e0a468", intensity: 2 },
      sun: { color: "#ffd9a0", intensity: 8, azimuthDeg: -14, elevationDeg: 24 },
      lamp: { color: "#ffb35c", intensity: 11, distance: 9, decay: 2 },
      shadowLamps: 1,
      windowFill: { color: "#a9c9f0", intensity: 22, distance: 8 },
    },
    view: {
      sky: ["#3f86d8", "#8cc4f0", "#fbd9a6"],
      sea: ["#2f9ab8", "#0e5f8f"],
      sun: "#fff1c8",
    },
    items: [
      {
        kind: "frame",
        place: { wall: "back", at: -3.35 },
        y: 1.95,
        width: 1.3,
        height: 0.9,
        painting: 0,
      },
      {
        kind: "frame",
        place: { wall: "back", at: -1.2 },
        y: 1.8,
        width: 0.65,
        height: 0.85,
        painting: 1,
      },
      {
        kind: "banner",
        place: { wall: "back", at: -0.5 },
        y: 1.75,
        width: 0.5,
        height: 1.5,
        dim: true,
      },
      {
        kind: "window",
        place: { wall: "back", at: 2.2 },
        width: 1.9,
        height: 1.5,
        sill: 1.2,
        curtains: true,
        plants: [BLOOMS[0], BLOOMS[1]],
      },
      {
        kind: "desk",
        place: { wall: "back", at: 2.2 },
        width: 2.3,
        things: [
          { thing: "lantern", u: 0.38, v: -0.1 },
          { thing: "books", u: -0.4, v: -0.1, count: 3, yawDeg: 6 },
          { thing: "openBook", u: -0.12, v: 0.15, yawDeg: -8 },
          { thing: "inkwell", u: 0.1, v: 0.18 },
        ],
      },
      {
        kind: "chair",
        place: { x: 1.8, z: -2.4, yawDeg: 168 },
        style: "stool",
        cushion: "#2f5d7a",
      },
      { kind: "globe", place: { x: 0.55, z: -3.1, yawDeg: 0 } },
      { kind: "polaroid", place: { wall: "back", at: 0.55 }, y: 2.0, width: 0.8 },
      { kind: "banner", place: { wall: "back", at: 3.95 }, y: 1.75, width: 0.7, height: 2.0 },
      {
        kind: "bookcase",
        place: { wall: "right", at: -2.4 },
        width: 1.6,
        height: 2.4,
        shelves: 5,
        seed: 3,
      },
      { kind: "floorLantern", place: { x: 3.7, z: -3.4, yawDeg: 0 } },
      { kind: "rug", place: { x: 1.2, z: -0.5, yawDeg: 6 }, width: 4.2, depth: 2.8 },
      { kind: "chest", place: { x: 3.4, z: -1.2, yawDeg: -90 }, y: 0, width: 0.95 },
      { kind: "barrel", place: { x: 2.9, z: -0.3, yawDeg: 0 }, scale: 1 },
      { kind: "plant", place: { x: 3.4, z: -2.3, yawDeg: 0 }, y: 0, scale: 0.7, bloom: BLOOMS[3] },
    ],
  },
  cv: {
    id: "cv",
    seed: 202,
    camera: {
      position: { x: -1, y: EYE_Y, z: 3.2 },
      target: { x: 0.8, y: LOOK_Y, z: -3.4 },
      fovDeg: FOV_DEG,
    },
    lighting: {
      exposure: 1.15,
      hemisphere: { sky: "#8fb0e0", ground: "#d89a60", intensity: 1.8 },
      sun: { color: "#ffd2a0", intensity: 3.5, azimuthDeg: 10, elevationDeg: 22 },
      lamp: { color: "#ffa94d", intensity: 11, distance: 9, decay: 2 },
      shadowLamps: 1,
      windowFill: { color: "#9fc0ec", intensity: 10, distance: 7 },
    },
    view: {
      sky: ["#4a82d0", "#86b9ec", "#f7d3a0"],
      sea: ["#2a8fb0", "#0d5a86"],
      sun: "#ffeec0",
    },
    items: [
      {
        kind: "frame",
        place: { wall: "back", at: -3.3 },
        y: 1.95,
        width: 1.4,
        height: 1,
        painting: 1,
      },
      {
        kind: "frame",
        place: { wall: "back", at: -1.15 },
        y: 1.85,
        width: 0.7,
        height: 0.95,
        painting: 0,
      },
      {
        kind: "window",
        place: { wall: "back", at: 1.5 },
        width: 1.2,
        height: 1.5,
        sill: 1.15,
        curtains: false,
        plants: [],
      },
      {
        kind: "bookcase",
        place: { wall: "back", at: 3.4 },
        width: 2.2,
        height: 2.7,
        shelves: 6,
        seed: 7,
      },
      {
        kind: "bookcase",
        place: { wall: "right", at: -2.0 },
        width: 2.6,
        height: 2.7,
        shelves: 6,
        seed: 9,
      },
      { kind: "chest", place: { x: 3.65, z: -0.6, yawDeg: -90 }, y: 0, width: 1.05 },
      { kind: "chest", place: { x: 3.7, z: -0.55, yawDeg: -84 }, y: 0.5, width: 0.8 },
      { kind: "chest", place: { x: 2.6, z: 0.2, yawDeg: -70 }, y: 0, width: 0.9 },
      { kind: "floorLantern", place: { x: 2.4, z: -2.2, yawDeg: 0 } },
      {
        kind: "desk",
        place: { x: 1.1, z: -3.0, yawDeg: 0 },
        width: 1.6,
        things: [
          { thing: "lantern", u: -0.3, v: -0.15 },
          { thing: "openBook", u: 0.0, v: 0.05, yawDeg: 14 },
          { thing: "inkwell", u: 0.33, v: -0.15 },
        ],
      },
      {
        kind: "chair",
        place: { x: 1.1, z: -2.05, yawDeg: 188 },
        style: "stool",
        cushion: "#7a2f2a",
      },
      { kind: "rug", place: { x: 1.9, z: -0.4, yawDeg: -4 }, width: 4, depth: 2.6 },
    ],
  },
  posts: {
    id: "posts",
    seed: 303,
    camera: {
      position: { x: -1.2, y: EYE_Y, z: 3.2 },
      target: { x: 0.9, y: LOOK_Y + 0.05, z: -3.4 },
      fovDeg: FOV_DEG,
    },
    lighting: {
      exposure: 1.2,
      hemisphere: { sky: "#9ec0ee", ground: "#e0a468", intensity: 1.9 },
      sun: { color: "#ffd8a8", intensity: 7, azimuthDeg: 20, elevationDeg: 26 },
      lamp: { color: "#ffb04f", intensity: 11, distance: 9, decay: 2 },
      shadowLamps: 1,
      windowFill: { color: "#a4c4f0", intensity: 12, distance: 7 },
    },
    view: {
      sky: ["#3f7fd0", "#8dc2ee", "#fbd7a2"],
      sea: ["#2d97b6", "#0f5e8c"],
      sun: "#fff0c6",
    },
    items: [
      {
        kind: "banner",
        place: { wall: "back", at: -3.4 },
        y: 1.8,
        width: 0.55,
        height: 1.6,
        dim: true,
      },
      {
        kind: "frame",
        place: { wall: "back", at: -1.15 },
        y: 1.85,
        width: 0.75,
        height: 0.95,
        painting: 1,
      },
      {
        kind: "window",
        place: { wall: "right", at: -2.0 },
        width: 1.3,
        height: 1.4,
        sill: 1.15,
        curtains: true,
        plants: [BLOOMS[2]],
      },
      {
        kind: "photoBoard",
        place: { wall: "back", at: 2.6 },
        y: 1.7,
        width: 3.2,
        height: 1.5,
        photos: 14,
        seed: 31,
      },
      {
        kind: "photoString",
        place: { wall: "back", at: 0 },
        from: 1.1,
        to: 4.1,
        y: 2.72,
        sag: 0.2,
        photos: 6,
        seed: 5,
      },
      {
        kind: "desk",
        place: { wall: "back", at: 2.6 },
        width: 2.6,
        things: [
          { thing: "lantern", u: 0.4, v: -0.1 },
          { thing: "papers", u: -0.3, v: 0.05, yawDeg: 10 },
          { thing: "books", u: -0.45, v: -0.15, count: 4, yawDeg: -4 },
          { thing: "inkwell", u: 0.0, v: 0.12 },
        ],
      },
      {
        kind: "chair",
        place: { x: 2.4, z: -2.35, yawDeg: 175 },
        style: "stool",
        cushion: "#1f6f78",
      },
      { kind: "wallLantern", place: { wall: "right", at: -3.4 }, y: 2.0 },
      { kind: "rug", place: { x: 1.6, z: -0.2, yawDeg: 3 }, width: 4, depth: 2.6 },
      { kind: "plant", place: { x: 4.2, z: -3.5, yawDeg: 0 }, y: 0, scale: 0.7, bloom: BLOOMS[0] },
      { kind: "barrel", place: { x: 3.6, z: -1.0, yawDeg: 16 }, scale: 1 },
    ],
  },
  contact: {
    id: "contact",
    seed: 404,
    camera: {
      position: { x: -1.2, y: EYE_Y, z: 3.2 },
      target: { x: 0.7, y: LOOK_Y, z: -3.4 },
      fovDeg: FOV_DEG,
    },
    lighting: {
      exposure: 1.2,
      hemisphere: { sky: "#9ec0ee", ground: "#e0a468", intensity: 2 },
      sun: { color: "#ffdba6", intensity: 8, azimuthDeg: -10, elevationDeg: 20 },
      lamp: { color: "#ffb35c", intensity: 11, distance: 9, decay: 2 },
      shadowLamps: 1,
      windowFill: { color: "#aacbf2", intensity: 22, distance: 8 },
    },
    view: {
      sky: ["#3f88dc", "#8ec6f2", "#fcdba8"],
      sea: ["#27a0c0", "#0c6794"],
      sun: "#fff2cc",
    },
    items: [
      {
        kind: "frame",
        place: { wall: "back", at: -3.3 },
        y: 1.95,
        width: 1.3,
        height: 0.9,
        painting: 0,
      },
      {
        kind: "frame",
        place: { wall: "back", at: -1.2 },
        y: 1.8,
        width: 0.65,
        height: 0.85,
        painting: 1,
      },
      {
        kind: "window",
        place: { wall: "back", at: 2.5 },
        width: 2.4,
        height: 1.5,
        sill: 1.15,
        curtains: true,
        plants: [BLOOMS[1], BLOOMS[0]],
      },
      {
        kind: "desk",
        place: { wall: "back", at: 2.5 },
        width: 2.4,
        things: [
          { thing: "letters", u: -0.25, v: 0.1, yawDeg: -12, count: 6 },
          { thing: "inkwell", u: 0.05, v: 0.15 },
          { thing: "lantern", u: 0.4, v: -0.15 },
          { thing: "papers", u: -0.42, v: -0.12, yawDeg: 8 },
        ],
      },
      {
        kind: "chair",
        place: { x: 2.1, z: -2.4, yawDeg: 176 },
        style: "stool",
        cushion: "#a63a2f",
      },
      { kind: "mailbox", place: { wall: "right", at: -2.3 }, y: 1.6 },
      { kind: "wallLantern", place: { wall: "right", at: -3.4 }, y: 2.2 },
      { kind: "letterBasket", place: { x: 3.0, z: -0.9, yawDeg: 20 } },
      { kind: "chest", place: { x: 3.85, z: -1.5, yawDeg: -90 }, y: 0, width: 0.95 },
      { kind: "rug", place: { x: 1.8, z: -0.4, yawDeg: -7 }, width: 4, depth: 2.6 },
      { kind: "plant", place: { x: 4.1, z: -3.5, yawDeg: 0 }, y: 0, scale: 0.7, bloom: BLOOMS[1] },
    ],
  },
};

export const ROOM_IDS = Object.keys(ROOM_PRESETS) as RoomId[];
