import { Matrix4 } from "three";

import { ROOM_PROPS, ROOM_SHELL, type RoomItem } from "@/config/rooms";
import { degToRad } from "@/lib/geometry";

import { between, mulberry32 } from "@/three/geometry/rng";

import { layoutPhotos, sagCurve, wallU } from "../../roomLayout";

import type { RoomKit } from "./kit";

export type PolaroidItem = Extract<RoomItem, { kind: "polaroid" }>;
export type BannerItem = Extract<RoomItem, { kind: "banner" }>;
export type PhotoBoardItem = Extract<RoomItem, { kind: "photoBoard" }>;
export type PhotoStringItem = Extract<RoomItem, { kind: "photoString" }>;
export type MailboxItem = Extract<RoomItem, { kind: "mailbox" }>;
export type FrameItem = Extract<RoomItem, { kind: "frame" }>;

const HALF = 2;
const CIRCLE_SEGMENTS = 12;
const ROD_SEGMENTS = 6;
const FULL_TURN = Math.PI * 2;
/** Layers of a picture stand this far above each other (metres). */
const LAYER = 0.003;
const PIN_SIZE = 0.03;
const NAIL_SIZE = 0.03;

/** Proportions of the small snapshots (shares of their own size). */
const SNAPSHOT = { border: 0.08, skyShare: 0.55, sunShare: 0.12, sunX: 0.2, sunY: 0.65 } as const;
const PEG = { width: 0.03, height: 0.07, depth: 0.025 } as const;

/** Proportions of the big polaroid's picture: bands (shares of the picture height) and the hiker. */
const POLAROID_ART = {
  skyShare: 0.62,
  seaShare: 0.2,
  sunSize: 0.075,
  sunX: 0.18,
  sunY: 0.18,
  haloGrow: 2,
  hillWidth: 0.32,
  hillTop: 0.34,
  hillEdge: 0.1,
  figure: { height: 0.5, x: -0.2, torso: 0.34, legs: 0.42, head: 0.1, pack: 0.2 },
  figureBase: 0.25,
  legWidth: 0.1,
  legOffset: 0.05,
  torsoWidth: 0.24,
  packWidth: 0.2,
  packTall: 1.6,
  packOffset: 0.2,
  hatWide: 1.7,
  hatThin: 0.3,
  hatLift: 1.1,
  pinLayer: 3,
} as const;

/** Proportions of the banner's compass star and trim. */
const BANNER_ART = {
  clothDepth: 0.3,
  clothSet: 0.4,
  starLong: 0.42,
  starShort: 0.2,
  starArm: 0.75,
  starY: 0.45,
  hubGrow: 1.3,
  trimDepth: 0.34,
  rodGrow: 2,
} as const;

const BOARD_ART = { corkDepth: 0.4, corkSet: 0.2, photoSet: 0.45 } as const;
const STRING_ART = { stand: 0.6 } as const;

const MAILBOX_ART = {
  slotShare: 0.62,
  slotHeight: 0.07,
  slotY: 0.18,
  slotDepth: 0.012,
  plateY: 0.25,
  flagPole: 0.025,
  flagPoleHeight: 0.5,
  flagPoleY: 0.1,
  flagBack: 0.3,
  flagY: 0.3,
  flagSize: { width: 0.1, height: 0.07, depth: 0.012 },
  plate: { width: 0.2, height: 0.05, depth: 0.012 },
  roofSlab: 0.03,
  letterShare: 0.6,
  letterTall: 0.8,
  letterY: 0.3,
  letterOut: 0.02,
  letterSpread: 0.08,
  letterTilt: 12,
} as const;

/** Rotate an offset (dx, dy) by `tilt` radians about the origin. */
function turn(dx: number, dy: number, tilt: number): { x: number; y: number } {
  const cos = Math.cos(tilt);
  const sin = Math.sin(tilt);
  return { x: dx * cos - dy * sin, y: dx * sin + dy * cos };
}

function circle(cx: number, cy: number, radius: number): [number, number][] {
  return Array.from({ length: CIRCLE_SEGMENTS }, (_, i): [number, number] => [
    cx + Math.cos((i / CIRCLE_SEGMENTS) * FULL_TURN) * radius,
    cy + Math.sin((i / CIRCLE_SEGMENTS) * FULL_TURN) * radius,
  ]);
}

interface SnapshotSpec {
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  tilt: number;
  sky: string;
  ground: string;
}

/** A small snapshot: white card, a sky over a darker ground and a sun dot. */
function addSnapshot(kit: RoomKit, photo: SnapshotSpec): void {
  const border = photo.width * SNAPSHOT.border;
  const pictureWidth = photo.width - border * HALF;
  const pictureHeight = photo.height - border * HALF - border;
  const at = (dx: number, dy: number, z: number) => {
    const offset = turn(dx, dy, photo.tilt);
    return { x: photo.x + offset.x, y: photo.y + offset.y, z };
  };
  const rotation = { x: 0, y: 0, z: photo.tilt };

  kit.box("flat", {
    size: { x: photo.width, y: photo.height, z: LAYER },
    at: at(0, 0, photo.z),
    rotation,
    color: ROOM_PROPS.photoBoard.card,
  });
  const skyHeight = pictureHeight * SNAPSHOT.skyShare;
  const groundHeight = pictureHeight - skyHeight;
  const topY = border / HALF + pictureHeight / HALF;
  kit.box("flat", {
    size: { x: pictureWidth, y: skyHeight, z: LAYER },
    at: at(0, topY - skyHeight / HALF, photo.z + LAYER),
    rotation,
    color: photo.sky,
  });
  kit.box("flat", {
    size: { x: pictureWidth, y: groundHeight, z: LAYER },
    at: at(0, topY - skyHeight - groundHeight / HALF, photo.z + LAYER),
    rotation,
    color: photo.ground,
  });
  const sun = pictureWidth * SNAPSHOT.sunShare;
  kit.box("flat", {
    size: { x: sun, y: sun, z: LAYER },
    at: at(pictureWidth * SNAPSHOT.sunX, topY - skyHeight * SNAPSHOT.sunY, photo.z + LAYER * HALF),
    rotation,
    color: ROOM_PROPS.polaroid.sun,
  });
}

/** The hiker with a backpack and a hat, a dark cut-out standing at the bottom of the picture. */
function addHiker(
  kit: RoomKit,
  at: { x: number; base: number; z: number },
  scale: number,
  colors: { body: string; pack: string },
): void {
  const f = POLAROID_ART.figure;
  const part = (w: number, h: number, dx: number, dy: number, color: string) =>
    kit.box("flat", {
      size: { x: w, y: h, z: LAYER * HALF },
      at: { x: at.x + dx, y: at.base + dy, z: at.z },
      color,
    });
  const legs = scale * f.legs;
  for (const side of [-1, 1]) {
    part(
      scale * POLAROID_ART.legWidth,
      legs,
      side * scale * POLAROID_ART.legOffset,
      legs / HALF,
      colors.body,
    );
  }
  part(
    scale * POLAROID_ART.torsoWidth,
    scale * f.torso,
    0,
    scale * (f.legs + f.torso / HALF),
    colors.body,
  );
  part(
    scale * POLAROID_ART.packWidth,
    scale * f.pack * POLAROID_ART.packTall,
    -scale * POLAROID_ART.packOffset,
    scale * (f.legs + f.pack),
    colors.pack,
  );
  part(scale * f.head, scale * f.head, 0, scale * (f.legs + f.torso + f.head / HALF), colors.body);
  part(
    scale * f.head * POLAROID_ART.hatWide,
    scale * f.head * POLAROID_ART.hatThin,
    0,
    scale * (f.legs + f.torso + f.head * POLAROID_ART.hatLift),
    colors.body,
  );
}

/** A framed, tilted polaroid with a sunset coast and a hiker with a backpack. */
export function buildPolaroid(kit: RoomKit, item: PolaroidItem): void {
  const p = ROOM_PROPS.polaroid;
  const art = POLAROID_ART;
  const width = item.width;
  const height = width * p.aspect;
  const z0 = -p.depth / HALF;
  const pictureWidth = width - p.border * HALF;
  const pictureHeight = height - p.border - p.bottomBorder;
  const pictureY = height / HALF - p.border - pictureHeight / HALF;
  const tilt = new Matrix4()
    .makeTranslation(0, item.y, 0)
    .multiply(new Matrix4().makeRotationZ(degToRad(p.tiltDeg)));

  kit.withFrame(tilt, () => {
    kit.box("timber", {
      size: { x: width + p.border, y: height + p.border, z: p.depth / HALF },
      at: { x: 0, y: 0, z: z0 + p.depth / (HALF * HALF) },
      color: p.frame,
    });
    const zCard = z0 + p.depth / HALF + LAYER;
    kit.box("flat", {
      size: { x: width, y: height, z: LAYER * HALF },
      at: { x: 0, y: 0, z: zCard },
      color: p.card,
    });
    const zPic = zCard + LAYER * HALF;
    const skyHeight = pictureHeight * art.skyShare;
    const seaHeight = pictureHeight * art.seaShare;
    const groundHeight = pictureHeight - skyHeight - seaHeight;
    const top = pictureY + pictureHeight / HALF;
    const [skyTop, skyLow] = p.sky;
    const half = skyHeight / HALF;
    kit.box("flat", {
      size: { x: pictureWidth, y: half, z: LAYER },
      at: { x: 0, y: top - half / HALF, z: zPic },
      color: skyTop,
    });
    kit.box("flat", {
      size: { x: pictureWidth, y: half, z: LAYER },
      at: { x: 0, y: top - half - half / HALF, z: zPic },
      color: skyLow,
    });
    kit.box("flat", {
      size: { x: pictureWidth, y: seaHeight, z: LAYER },
      at: { x: 0, y: top - skyHeight - seaHeight / HALF, z: zPic },
      color: p.sea,
    });
    kit.box("flat", {
      size: { x: pictureWidth, y: groundHeight, z: LAYER },
      at: { x: 0, y: top - skyHeight - seaHeight - groundHeight / HALF, z: zPic },
      color: p.hills,
    });
    const horizon = top - skyHeight;
    const zSun = zPic + LAYER;
    const sunX = pictureWidth * art.sunX;
    const sunY = horizon + skyHeight * art.sunY;
    kit.polygon(
      "flat",
      circle(sunX, sunY, pictureHeight * art.sunSize * art.haloGrow),
      zSun,
      p.sky[1],
    );
    kit.polygon("flat", circle(sunX, sunY, pictureHeight * art.sunSize), zSun + LAYER, p.sun);
    kit.polygon(
      "flat",
      [
        [-pictureWidth / HALF, horizon],
        [-pictureWidth * art.hillEdge, horizon],
        [-pictureWidth * art.hillWidth, horizon + skyHeight * art.hillTop],
      ],
      zSun,
      p.hills,
    );
    addHiker(
      kit,
      {
        x: pictureWidth * art.figure.x,
        base: top - skyHeight - seaHeight - groundHeight * art.figureBase,
        z: zSun + LAYER * HALF,
      },
      pictureHeight * art.figure.height,
      { body: p.figure, pack: p.pack },
    );
    // A pin at the top.
    kit.box("flat", {
      size: { x: PIN_SIZE, y: PIN_SIZE, z: PIN_SIZE },
      at: { x: 0, y: height / HALF - p.border / HALF, z: zPic + LAYER * art.pinLayer },
      color: ROOM_PROPS.photoBoard.pin,
    });
  });
}

/** A hanging pennant: a rod, navy cloth with gold trim, a swallowtail and a compass star. */
export function buildBanner(kit: RoomKit, item: BannerItem): void {
  const b = ROOM_PROPS.banner;
  const art = BANNER_ART;
  const z0 = -b.depth / HALF;
  const top = item.y + item.height / HALF;
  const clothHeight = item.height - b.tail;
  const zCloth = z0 + b.depth * art.clothSet;
  const rodLength = item.width + b.rodRadius * art.rodGrow * HALF;
  const clothThickness = b.depth * art.clothDepth;
  const dim = item.dim === true;
  const clothColor = dim ? b.dim.cloth : b.cloth;
  const trimColor = dim ? b.dim.trim : b.trim;
  const emblemColor = dim ? b.dim.emblem : b.emblem;
  kit.cylinder("timber", {
    radiusTop: b.rodRadius,
    radiusBottom: b.rodRadius,
    height: rodLength,
    segments: ROD_SEGMENTS,
    at: { x: rodLength / HALF, y: top, z: z0 + b.rodRadius * HALF },
    rotation: { x: 0, y: 0, z: Math.PI / HALF },
    color: ROOM_SHELL.colors.post,
  });
  const clothY = top - clothHeight / HALF - b.rodRadius;
  kit.box("flat", {
    size: { x: item.width, y: clothHeight, z: clothThickness },
    at: { x: 0, y: clothY, z: zCloth },
    color: clothColor,
  });
  const clothBottom = top - clothHeight - b.rodRadius;
  const zTail = zCloth + clothThickness / HALF;
  for (const side of [-1, 1]) {
    const x0 = side < 0 ? -item.width / HALF : 0;
    kit.polygon(
      "flat",
      [
        [x0, clothBottom],
        [x0 + item.width / (HALF * HALF), clothBottom - b.tail],
        [x0 + item.width / HALF, clothBottom],
      ],
      zTail,
      clothColor,
    );
  }
  for (const side of [-1, 1]) {
    kit.box("flat", {
      size: { x: b.trimWidth, y: clothHeight, z: b.depth * art.trimDepth },
      at: { x: (side * (item.width - b.trimWidth)) / HALF, y: clothY, z: zCloth },
      color: trimColor,
    });
  }
  const cy = top - clothHeight * art.starY;
  const zStar = zTail + LAYER;
  const long = item.width * art.starLong;
  const short = long * art.starShort;
  const arm = long * art.starArm;
  kit.polygon(
    "flat",
    [
      [0, cy - long],
      [short, cy],
      [0, cy + long],
      [-short, cy],
    ],
    zStar,
    emblemColor,
  );
  kit.polygon(
    "flat",
    [
      [-arm, cy],
      [0, cy - short],
      [arm, cy],
      [0, cy + short],
    ],
    zStar,
    emblemColor,
  );
  kit.polygon("flat", circle(0, cy, short * art.hubGrow), zStar + LAYER, clothColor);
}

/** A cork board in a wooden frame covered with pinned snapshots. */
export function buildPhotoBoard(kit: RoomKit, item: PhotoBoardItem): void {
  const board = ROOM_PROPS.photoBoard;
  const z0 = -board.depth / HALF;
  const innerWidth = item.width - board.frame * HALF;
  const innerHeight = item.height - board.frame * HALF;
  kit.box("flat", {
    size: { x: innerWidth, y: innerHeight, z: board.depth * BOARD_ART.corkDepth },
    at: { x: 0, y: item.y, z: z0 + board.depth * BOARD_ART.corkSet },
    color: board.cork,
  });
  for (const side of [-1, 1]) {
    kit.box("timber", {
      size: { x: board.frame, y: item.height, z: board.depth },
      at: { x: (side * (item.width - board.frame)) / HALF, y: item.y, z: 0 },
      color: board.frameColor,
    });
    kit.box("timber", {
      size: { x: item.width, y: board.frame, z: board.depth },
      at: { x: 0, y: item.y + (side * (item.height - board.frame)) / HALF, z: 0 },
      color: board.frameColor,
    });
  }
  const photos = layoutPhotos(
    mulberry32(item.seed),
    { width: innerWidth, depth: innerHeight },
    item.photos,
    board.attempts,
    board.photo,
    { skies: board.paletteSkies.length, grounds: board.paletteGrounds.length },
  );
  photos.forEach((photo, index) => {
    const z = z0 + board.depth * BOARD_ART.photoSet + index * LAYER * HALF;
    const x = -innerWidth / HALF + photo.x;
    const y = item.y - innerHeight / HALF + photo.y;
    addSnapshot(kit, {
      x,
      y,
      z,
      width: photo.width,
      height: photo.height,
      tilt: degToRad(photo.tiltDeg),
      sky: board.paletteSkies[photo.skyIndex % board.paletteSkies.length] ?? board.card,
      ground: board.paletteGrounds[photo.groundIndex % board.paletteGrounds.length] ?? board.card,
    });
    kit.box("flat", {
      size: { x: PIN_SIZE, y: PIN_SIZE, z: PIN_SIZE },
      at: { x, y: y + photo.height / HALF - PIN_SIZE, z: z + LAYER * HALF },
      color: board.pin,
    });
  });
}

/** A cord strung between two nails with snapshots clipped along it. */
export function buildPhotoString(kit: RoomKit, item: PhotoStringItem): void {
  const s = ROOM_PROPS.photoString;
  const z = -s.depth / HALF + s.depth * STRING_ART.stand + s.lift;
  const { wall } = item.place;
  const mid = (item.from + item.to) / HALF;
  const left = wallU(ROOM_SHELL, wall, item.from) - wallU(ROOM_SHELL, wall, mid);
  const right = wallU(ROOM_SHELL, wall, item.to) - wallU(ROOM_SHELL, wall, mid);
  const points = sagCurve(
    { x: left, y: item.y, z },
    { x: right, y: item.y, z },
    item.sag,
    s.segments,
  );
  for (let i = 0; i + 1 < points.length; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    if (!a || !b) continue;
    kit.box("flat", {
      size: { x: Math.hypot(b.x - a.x, b.y - a.y), y: s.cord, z: s.cord },
      at: { x: (a.x + b.x) / HALF, y: (a.y + b.y) / HALF, z },
      rotation: { x: 0, y: 0, z: Math.atan2(b.y - a.y, b.x - a.x) },
      color: s.cordColor,
    });
  }
  for (const end of [points[0], points[points.length - 1]]) {
    if (!end) continue;
    kit.box("flat", {
      size: { x: NAIL_SIZE, y: NAIL_SIZE, z: NAIL_SIZE },
      at: { x: end.x, y: end.y, z: z - s.cord },
      color: s.nail,
    });
  }

  const random = mulberry32(item.seed);
  const { paletteSkies, paletteGrounds } = ROOM_PROPS.photoBoard;
  for (let i = 0; i < item.photos; i += 1) {
    const t = (i + 1) / (item.photos + 1);
    const point = points[Math.round(t * s.segments)];
    if (!point) continue;
    const height = s.photo.width / s.photo.aspect;
    addSnapshot(kit, {
      x: point.x,
      y: point.y - PEG.height / HALF - height / HALF,
      z: z + s.cord * HALF + LAYER * HALF,
      width: s.photo.width,
      height,
      tilt: degToRad(between(random, -s.photo.maxTiltDeg, s.photo.maxTiltDeg)),
      sky: paletteSkies[Math.floor(random() * paletteSkies.length)] ?? ROOM_PROPS.photoBoard.card,
      ground:
        paletteGrounds[Math.floor(random() * paletteGrounds.length)] ?? ROOM_PROPS.photoBoard.card,
    });
    kit.box("flat", {
      size: { x: PEG.width, y: PEG.height, z: PEG.depth },
      at: { x: point.x, y: point.y - PEG.height / HALF + s.cord, z: z + s.cord },
      color: s.peg,
    });
  }
}

/** A wall-mounted wooden post box with a slot, a flag, a nameplate and letters sticking out. */
export function buildMailbox(kit: RoomKit, item: MailboxItem): void {
  const m = ROOM_PROPS.mailbox;
  const art = MAILBOX_ART;
  const z0 = -m.depth / HALF;
  const centre = { x: 0, y: item.y, z: z0 + m.depth / HALF };
  const front = centre.z + m.depth / HALF;
  kit.box("timber", { size: { x: m.width, y: m.height, z: m.depth }, at: centre, color: m.body });
  // Gabled roof: two slabs leaning on each other.
  const run = m.depth / HALF + m.roofOverhang;
  const slope = Math.atan2(m.roofRise, run);
  for (const side of [-1, 1]) {
    kit.box("timber", {
      size: { x: m.width + m.roofOverhang * HALF, y: art.roofSlab, z: Math.hypot(run, m.roofRise) },
      at: {
        x: 0,
        y: item.y + m.height / HALF + m.roofRise / HALF,
        z: centre.z + (side * run) / HALF,
      },
      rotation: { x: side * slope, y: 0, z: 0 },
      color: m.trim,
    });
  }
  kit.box("flat", {
    size: { x: m.width * art.slotShare, y: m.height * art.slotHeight, z: art.slotDepth },
    at: { x: 0, y: item.y + m.height * art.slotY, z: front },
    color: m.slot,
  });
  kit.box("timber", {
    size: { x: art.plate.width, y: art.plate.height, z: art.plate.depth },
    at: { x: 0, y: item.y - m.height * art.plateY, z: front },
    color: m.flag,
  });
  const poleX = m.width / HALF + art.flagPole;
  const poleZ = front - m.depth * art.flagBack;
  kit.box("flat", {
    size: { x: art.flagPole, y: m.height * art.flagPoleHeight, z: art.flagPole },
    at: { x: poleX, y: item.y + m.height * art.flagPoleY, z: poleZ },
    color: m.trim,
  });
  kit.box("flat", {
    size: { x: art.flagSize.width, y: art.flagSize.height, z: art.flagSize.depth },
    at: { x: poleX + art.flagSize.width / HALF, y: item.y + m.height * art.flagY, z: poleZ },
    color: m.flag,
  });
  const letter = ROOM_PROPS.letter;
  // One letter sticking out of the slot.
  for (const side of [1]) {
    kit.box("flat", {
      size: {
        x: letter.width * art.letterShare,
        y: letter.depth * art.letterTall,
        z: letter.thickness,
      },
      at: {
        x: side * art.letterSpread,
        y: item.y + m.height * art.letterY,
        z: front + art.letterOut,
      },
      rotation: { x: 0, y: 0, z: degToRad(side * art.letterTilt) },
      color: m.paper,
    });
  }
}

const FRAME_ART = { canvasSet: 0.35, seaShare: 0.14, sunX: 0.22, sunY: 0.45 } as const;

/** A dim framed painting for the calm side of the picture: a dark coast under a faded sky. */
export function buildFrame(kit: RoomKit, item: FrameItem): void {
  const f = ROOM_PROPS.frame;
  const painting = f.paintings[item.painting % f.paintings.length] ?? f.paintings[0];
  const z0 = -f.depth / HALF;
  const innerWidth = item.width - f.border * HALF;
  const innerHeight = item.height - f.border * HALF;
  for (const side of [-1, 1]) {
    kit.box("timber", {
      size: { x: f.border, y: item.height, z: f.depth },
      at: { x: (side * (item.width - f.border)) / HALF, y: item.y, z: 0 },
      color: f.wood,
    });
    kit.box("timber", {
      size: { x: item.width, y: f.border, z: f.depth },
      at: { x: 0, y: item.y + (side * (item.height - f.border)) / HALF, z: 0 },
      color: f.wood,
    });
  }
  const z = z0 + f.depth * FRAME_ART.canvasSet;
  const top = item.y + innerHeight / HALF;
  const skyHeight = innerHeight * f.skyShare;
  const seaHeight = innerHeight * FRAME_ART.seaShare;
  const groundHeight = innerHeight - skyHeight - seaHeight;
  const band = (height: number, from: number, color: string) =>
    kit.box("flat", {
      size: { x: innerWidth, y: height, z: LAYER },
      at: { x: 0, y: top - from - height / HALF, z },
      color,
    });
  band(skyHeight, 0, painting.sky);
  band(seaHeight, skyHeight, painting.sea);
  band(groundHeight, skyHeight + seaHeight, painting.ground);
  kit.polygon(
    "flat",
    circle(innerWidth * FRAME_ART.sunX, top - skyHeight * FRAME_ART.sunY, innerHeight * f.sunShare),
    z + LAYER,
    painting.sun,
  );
}
