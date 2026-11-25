import { Matrix4 } from "three";

import { HOUSE } from "@/config/builders";
import { LANTERN } from "@/config/props";
import { ROOM_PROPS } from "@/config/rooms";
import { degToRad, type Vec3 } from "@/lib/geometry";

import { between, type Random } from "@/three/geometry/rng";

import { addCap, addHangingLantern, addLamp, addPostLantern } from "../../createLantern";

import { ROOM_ANCHORS, type RoomKit } from "./kit";

const HALF = 2;
const SEAL_SEGMENTS = 6;
const RIM_GROW = 1.04;
const RIM_HEIGHT = 0.04;
const LETTER_REACH = 0.5;
const LETTER_LIFT = 0.02;
const MAX_YAW = 90;
const MAX_LETTER_TILT = 14;
/** Small shapes on a desk (shares and offsets of the sizes in config). */
const TINY = {
  sealShare: 0.14,
  pileSpreadX: 0.05,
  pileSpreadZ: 0.04,
  pileYaw: 28,
  bookYaw: 12,
  openBookMargin: 0.02,
  pageLift: 0.75,
  pageTilt: 5,
  inkFoot: 1.1,
  quillWidth: 0.012,
  quillTall: 4,
  quillLift: 2.4,
  quillOffset: 0.03,
  quillTilt: -14,
  paperStepX: 0.02,
  paperStepZ: 0.01,
  paperTurn: 9,
  mugTaper: 0.9,
  inkSegments: 8,
  mugSegments: 8,
} as const;

const { desktop, letter, tableLantern, wallLantern, floorLantern } = ROOM_PROPS;

function lanternBatches(kit: RoomKit) {
  return { stone: kit.batches.stone, timber: kit.batches.timber, glass: kit.batches.glass };
}

/** A matrix for a lantern part: the item frame, then a move and a uniform scale. */
function lanternMatrix(kit: RoomKit, at: Vec3, scale: number): Matrix4 {
  return kit.frame
    .clone()
    .multiply(new Matrix4().makeTranslation(at.x, at.y, at.z))
    .multiply(new Matrix4().makeScale(scale, scale, scale));
}

/** A small lantern standing at `at` (on a desk): a lamp with a cap on a brass foot; it glows. */
export function addTableLantern(kit: RoomKit, at: Vec3): void {
  const { scale, base, footHeight, footScale } = tableLantern;
  const foot = LANTERN.lamp.size * scale * footScale;
  kit.box("flat", {
    size: { x: foot, y: footHeight, z: foot },
    at: { x: at.x, y: at.y + footHeight / HALF, z: at.z },
    color: base,
  });
  const matrix = lanternMatrix(kit, { x: at.x, y: at.y + footHeight, z: at.z }, scale);
  addLamp(lanternBatches(kit), 0, matrix);
  addCap(lanternBatches(kit), LANTERN.lamp.height, matrix);
  kit.anchor(ROOM_ANCHORS.lamp, {
    x: at.x,
    y: at.y + footHeight + (LANTERN.lamp.height / HALF) * scale,
    z: at.z,
  });
}

/** A lantern on an arm out of the wall at height `y` (the wall is at local z = -depth / 2). */
export function addWallLantern(kit: RoomKit, y: number): void {
  const wallZ = -wallLantern.depth / HALF;
  addHangingLantern(
    lanternBatches(kit),
    kit.frame.clone().multiply(new Matrix4().makeTranslation(0, y, wallZ)),
  );
  kit.anchor(
    ROOM_ANCHORS.lamp,
    {
      x: 0,
      y: y - LANTERN.lamp.height / HALF,
      z: wallZ + HOUSE.wallLantern.armLength,
    },
    wallLantern.light,
  );
}

/** A standing lantern (the post lantern of the square, smaller) on the floor at the item's centre. */
export function addFloorLantern(kit: RoomKit): void {
  const scale = floorLantern.scale;
  addPostLantern(lanternBatches(kit), lanternMatrix(kit, { x: 0, y: 0, z: 0 }, scale));
  const lampCentre = LANTERN.base.height + LANTERN.post.height + LANTERN.lamp.height / HALF;
  kit.anchor(ROOM_ANCHORS.lamp, { x: 0, y: lampCentre * scale, z: 0 });
}

/** One sealed letter lying on `y`, turned by `yawDeg`, at (x, z). */
export function addLetter(kit: RoomKit, at: Vec3, yawDeg: number, tiltDeg = 0): void {
  const yaw = degToRad(yawDeg);
  kit.box("flat", {
    size: { x: letter.width, y: letter.thickness, z: letter.depth },
    at,
    rotation: { x: degToRad(tiltDeg), y: yaw, z: 0 },
    color: ROOM_PROPS.letterBasket.paper,
  });
  kit.cylinder("flat", {
    radiusTop: letter.depth * TINY.sealShare,
    radiusBottom: letter.depth * TINY.sealShare,
    height: letter.thickness,
    segments: SEAL_SEGMENTS,
    at: { x: at.x, y: at.y + letter.thickness, z: at.z },
    color: ROOM_PROPS.letterBasket.seal,
  });
}

/** A loose pile of letters. */
export function addLetterPile(
  kit: RoomKit,
  random: Random,
  at: Vec3,
  yawDeg: number,
  count: number,
): void {
  for (let i = 0; i < count; i += 1) {
    addLetter(
      kit,
      {
        x: at.x + between(random, -TINY.pileSpreadX, TINY.pileSpreadX),
        y: at.y + i * letter.thickness * 2,
        z: at.z + between(random, -TINY.pileSpreadZ, TINY.pileSpreadZ),
      },
      yawDeg + between(random, -TINY.pileYaw, TINY.pileYaw),
    );
  }
}

/** A stack of closed books, each turned a little. */
export function addBookStack(
  kit: RoomKit,
  random: Random,
  at: Vec3,
  count: number,
  yawDeg: number,
): void {
  const { book } = desktop;
  const colors = ROOM_PROPS.bookcase.books.colors;
  for (let i = 0; i < count; i += 1) {
    kit.box("flat", {
      size: { x: book.width, y: book.thickness, z: book.depth },
      at: { x: at.x, y: at.y + book.thickness * (i + 1 / HALF), z: at.z },
      rotation: { x: 0, y: degToRad(yawDeg + between(random, -TINY.bookYaw, TINY.bookYaw)), z: 0 },
      color: colors[Math.floor(random() * colors.length)] ?? colors[0] ?? "#fff",
    });
  }
}

/** An open book: two page blocks tilted into a shallow V on a cover. */
export function addOpenBook(kit: RoomKit, at: Vec3, yawDeg: number): void {
  const { openBook } = desktop;
  const yaw = degToRad(yawDeg);
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const half = openBook.width / HALF;
  kit.box("flat", {
    size: {
      x: openBook.width + TINY.openBookMargin,
      y: openBook.thickness / HALF,
      z: openBook.depth + TINY.openBookMargin,
    },
    at: { x: at.x, y: at.y + openBook.thickness / (HALF * HALF), z: at.z },
    rotation: { x: 0, y: yaw, z: 0 },
    color: openBook.cover,
  });
  for (const side of [-1, 1]) {
    kit.box("flat", {
      size: { x: half, y: openBook.thickness / HALF, z: openBook.depth },
      at: {
        x: at.x + (side * half * cos) / HALF,
        y: at.y + openBook.thickness * TINY.pageLift,
        z: at.z - (side * half * sin) / HALF,
      },
      rotation: { x: 0, y: yaw, z: side * degToRad(TINY.pageTilt) },
      color: openBook.page,
    });
  }
}

/** An inkwell with a quill standing in it. */
export function addInkwell(kit: RoomKit, at: Vec3): void {
  const { inkwell } = desktop;
  kit.cylinder("flat", {
    radiusTop: inkwell.radius,
    radiusBottom: inkwell.radius * TINY.inkFoot,
    height: inkwell.height,
    segments: TINY.inkSegments,
    at,
    color: inkwell.color,
  });
  kit.box("flat", {
    size: { x: TINY.quillWidth, y: inkwell.height * TINY.quillTall, z: TINY.quillWidth },
    at: { x: at.x + TINY.quillOffset, y: at.y + inkwell.height * TINY.quillLift, z: at.z },
    rotation: { x: 0, y: 0, z: degToRad(TINY.quillTilt) },
    color: inkwell.quill,
  });
}

/** A sheet or two of paper. */
export function addPapers(kit: RoomKit, at: Vec3, yawDeg: number): void {
  const { papers } = desktop;
  for (let i = 0; i < HALF; i += 1) {
    kit.box("flat", {
      size: { x: papers.width, y: papers.thickness, z: papers.depth },
      at: {
        x: at.x + i * TINY.paperStepX,
        y: at.y + papers.thickness * (i + 1 / HALF),
        z: at.z - i * TINY.paperStepZ,
      },
      rotation: { x: 0, y: degToRad(yawDeg + i * TINY.paperTurn), z: 0 },
      color: papers.color,
    });
  }
}

export function addMug(kit: RoomKit, at: Vec3): void {
  const { mug } = desktop;
  kit.cylinder("flat", {
    radiusTop: mug.radius,
    radiusBottom: mug.radius * TINY.mugTaper,
    height: mug.height,
    segments: TINY.mugSegments,
    at,
    color: mug.color,
  });
}

/** A wicker basket on the floor (at the item's centre) full of letters. */
export function addLetterBasket(kit: RoomKit, random: Random): void {
  const basket = ROOM_PROPS.letterBasket;
  kit.cylinder("timber", {
    radiusTop: basket.radiusTop,
    radiusBottom: basket.radiusBottom,
    height: basket.height,
    segments: basket.segments,
    at: { x: 0, y: 0, z: 0 },
    color: basket.wood,
  });
  kit.cylinder("timber", {
    radiusTop: basket.radiusTop * RIM_GROW,
    radiusBottom: basket.radiusTop * RIM_GROW,
    height: RIM_HEIGHT,
    segments: basket.segments,
    at: { x: 0, y: basket.height - RIM_HEIGHT, z: 0 },
    color: basket.rim,
  });
  for (let i = 0; i < basket.letters; i += 1) {
    const angle = (i / basket.letters) * Math.PI * HALF;
    addLetter(
      kit,
      {
        x: Math.cos(angle) * basket.radiusTop * LETTER_REACH,
        y: basket.height + LETTER_LIFT * (i % HALF),
        z: Math.sin(angle) * basket.radiusTop * LETTER_REACH,
      },
      between(random, -MAX_YAW, MAX_YAW),
      between(random, -MAX_LETTER_TILT, MAX_LETTER_TILT),
    );
  }
}

const COAT_STAND_BACK = -0.01;

/**
 * A coat stand in the middle of its footprint: a round foot, a pole, two rings of brass-tipped hooks
 * and a navy coat and an oxblood scarf hanging from them.
 */
export function addCoatStand(kit: RoomKit): void {
  const { coatStand } = ROOM_PROPS;
  const foot = { x: 0, y: 0, z: 0 };
  kit.cylinder("timber", {
    radiusTop: coatStand.baseRadius,
    radiusBottom: coatStand.baseRadius,
    height: coatStand.baseHeight,
    segments: coatStand.segments,
    at: foot,
    color: coatStand.wood,
  });
  kit.cylinder("timber", {
    radiusTop: coatStand.poleRadius,
    radiusBottom: coatStand.poleRadius,
    height: coatStand.height,
    segments: coatStand.segments,
    at: foot,
    color: coatStand.wood,
  });
  coatStand.rings.forEach((share, ring) => {
    const y = coatStand.height * share;
    for (let i = 0; i < coatStand.hooks; i += 1) {
      const angle = ((i + ring / HALF) / coatStand.hooks) * Math.PI * HALF;
      const reach = coatStand.hookLength / HALF;
      kit.box("flat", {
        size: { x: coatStand.hookLength, y: coatStand.hookSize, z: coatStand.hookSize },
        at: {
          x: Math.cos(angle) * (coatStand.poleRadius + reach),
          y,
          z: Math.sin(angle) * (coatStand.poleRadius + reach),
        },
        rotation: { x: 0, y: -angle, z: 0 },
        color: coatStand.brass,
      });
    }
  });
  const { coat, scarf } = coatStand;
  const reach = coatStand.poleRadius + coatStand.hookLength;
  kit.box("flat", {
    size: { x: coat.width, y: coat.height, z: coat.depth },
    at: { x: reach, y: coatStand.height * coat.top - coat.height / HALF, z: COAT_STAND_BACK },
    rotation: { x: 0, y: Math.PI / HALF, z: 0 },
    color: coat.color,
  });
  kit.box("flat", {
    size: { x: scarf.depth, y: scarf.height, z: scarf.width },
    at: {
      x: -reach,
      y: coatStand.height * scarf.top - scarf.height / HALF,
      z: COAT_STAND_BACK,
    },
    color: scarf.color,
  });
}
