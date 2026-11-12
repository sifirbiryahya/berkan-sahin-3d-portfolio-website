import { Matrix4 } from "three";

import { ROOM_PROPS, ROOM_SHELL, type RoomItem } from "@/config/rooms";
import { degToRad, type Vec3 } from "@/lib/geometry";

import type { RoomKit } from "./kit";

/**
 * Props of the walkable rooms (docs/adr/0013): the casing of a projection screen, the projector
 * that throws onto it, and the things that tell what a room is about (the CV room: a laptop, a
 * model ship and a ship's wheel for the shipyard internship). Like every part they only draw into
 * the kit's batches, so they cost no draw call of their own.
 */

export type ScreenCaseItem = Extract<RoomItem, { kind: "screenCase" }>;
export type ProjectorItem = Extract<RoomItem, { kind: "projector" }>;
export type ShipWheelItem = Extract<RoomItem, { kind: "shipWheel" }>;
export type ShipModelItem = Extract<RoomItem, { kind: "shipModel" }>;

const HALF = 2;
const QUARTER_TURN = Math.PI / HALF;
const FULL_TURN = Math.PI * HALF;
/** Thin layers (a key bed, a glowing screen) stand this far above what they lie on. */
const LAYER = 0.004;
/** Boxes that meet end to end overlap by this share, so no gap shows between them. */
const OVERLAP = 1.06;
/** The board of the screen stops this far short of the casing's front (the picture hangs there). */
const BOARD_SETBACK = 0.02;
const WHEEL_RIM_DEPTH = 0.7;
const WHEEL_SPOKE_DEPTH = 0.5;
const WHEEL_CAP_SHARE = 0.5;
const SHIP_STAND_WIDTH = 0.5;
const SHIP_DECK_HEIGHT = 0.015;
const SHIP_DECK_SHARE = 0.9;
const LAPTOP_KEYS_WIDTH = 0.86;
const LAPTOP_KEYS_SET = 0.08;

/**
 * The casing of a projection screen against a wall (the item's frame: z = -depth / 2 is the wall):
 * a dark board that shows as a border around the picture, the roller it unrolls from, and the bar
 * that weighs it down. The picture itself is not part of the room's geometry.
 */
export function buildScreenCase(kit: RoomKit, item: ScreenCaseItem): void {
  const c = ROOM_PROPS.screenCase;
  const boardWidth = item.width + c.border * HALF;
  const boardHeight = item.height + c.border * HALF;
  kit.box("flat", {
    size: { x: boardWidth, y: boardHeight, z: c.depth - BOARD_SETBACK },
    at: { x: 0, y: item.y, z: -BOARD_SETBACK / HALF },
    color: c.board,
    omit: ["nz"],
  });

  const rollerLength = boardWidth + c.rollerOverhang * HALF;
  const rollerY = item.y + boardHeight / HALF + c.rollerRadius / HALF;
  kit.cylinder("timber", {
    radiusTop: c.rollerRadius,
    radiusBottom: c.rollerRadius,
    height: rollerLength,
    segments: c.rollerSegments,
    at: { x: rollerLength / HALF, y: rollerY, z: 0 },
    rotation: { x: 0, y: 0, z: QUARTER_TURN },
    color: c.roller,
  });
  for (const side of [-1, 1]) {
    kit.cylinder("flat", {
      radiusTop: c.rollerRadius * OVERLAP,
      radiusBottom: c.rollerRadius * OVERLAP,
      height: c.capLength,
      segments: c.rollerSegments,
      at: { x: side * (rollerLength / HALF) + (side < 0 ? c.capLength : 0), y: rollerY, z: 0 },
      rotation: { x: 0, y: 0, z: QUARTER_TURN },
      color: c.cap,
    });
  }

  kit.box("timber", {
    size: { x: boardWidth + c.barOverhang * HALF, y: c.barHeight, z: c.depth },
    at: { x: 0, y: item.y - boardHeight / HALF - c.barHeight / HALF, z: 0 },
    color: c.roller,
  });
}

/** Where the lens of a projector is, in the projector's own frame (it throws towards +z). */
export function projectorLens(item: ProjectorItem): Vec3 {
  const { body, lens } = ROOM_PROPS.projector;
  return { x: 0, y: item.height, z: body.depth / HALF + lens.length };
}

/**
 * A projector at the item's centre, throwing towards +z: on a pole stand on the floor, or hung
 * from the ceiling on a rod with a plate (`mount: "ceiling"`).
 */
export function buildProjector(kit: RoomKit, item: ProjectorItem): void {
  const p = ROOM_PROPS.projector;
  if (item.mount === "ceiling") {
    const bodyTop = item.height + p.body.height / HALF;
    const plateBottom = ROOM_SHELL.height - p.ceilingPlate.height;
    kit.cylinder("timber", {
      radiusTop: p.ceilingPlate.radius,
      radiusBottom: p.ceilingPlate.radius,
      height: p.ceilingPlate.height,
      segments: p.segments,
      at: { x: 0, y: plateBottom, z: 0 },
      color: p.stand,
    });
    kit.cylinder("timber", {
      radiusTop: p.poleRadius,
      radiusBottom: p.poleRadius,
      height: plateBottom - bodyTop,
      segments: p.segments,
      at: { x: 0, y: bodyTop, z: 0 },
      color: p.stand,
    });
  } else {
    const bodyBottom = item.height - p.body.height / HALF;
    kit.cylinder("timber", {
      radiusTop: p.baseRadius,
      radiusBottom: p.baseRadius,
      height: p.baseHeight,
      segments: p.segments,
      at: { x: 0, y: 0, z: 0 },
      color: p.stand,
    });
    kit.cylinder("timber", {
      radiusTop: p.poleRadius,
      radiusBottom: p.poleRadius,
      height: bodyBottom,
      segments: p.segments,
      at: { x: 0, y: 0, z: 0 },
      color: p.stand,
    });
  }
  kit.box("flat", {
    size: { x: p.body.width, y: p.body.height, z: p.body.depth },
    at: { x: 0, y: item.height, z: 0 },
    color: p.housing,
  });
  kit.box("flat", {
    size: { x: p.body.width * OVERLAP, y: p.trimHeight, z: p.body.depth * OVERLAP },
    at: { x: 0, y: item.height + p.body.height / HALF - p.trimHeight, z: 0 },
    color: p.trim,
  });
  // The lens points along +z and glows.
  kit.cylinder("glass", {
    radiusTop: p.lens.radius,
    radiusBottom: p.lens.radius,
    height: p.lens.length,
    segments: p.segments,
    at: { x: 0, y: item.height, z: p.body.depth / HALF },
    rotation: { x: QUARTER_TURN, y: 0, z: 0 },
    color: p.lensColor,
  });
}

/** A ship's wheel flat against a wall: a rim of short timbers, spokes with handles and a brass hub. */
export function buildShipWheel(kit: RoomKit, item: ShipWheelItem): void {
  const w = ROOM_PROPS.shipWheel;
  const { radius, y } = item;
  const segment = radius * HALF * Math.tan(Math.PI / w.rimSegments) * OVERLAP;
  for (let i = 0; i < w.rimSegments; i += 1) {
    const angle = (i * FULL_TURN) / w.rimSegments;
    kit.box("timber", {
      size: { x: segment, y: w.rimWidth, z: w.depth * WHEEL_RIM_DEPTH },
      at: { x: Math.cos(angle) * radius, y: y + Math.sin(angle) * radius, z: 0 },
      // The long side lies along the circle.
      rotation: { x: 0, y: 0, z: angle + QUARTER_TURN },
      color: w.wood,
    });
  }
  for (let i = 0; i < w.bars; i += 1) {
    kit.box("timber", {
      size: {
        x: (radius + w.handle) * HALF,
        y: w.spokeWidth,
        z: w.depth * WHEEL_SPOKE_DEPTH,
      },
      at: { x: 0, y, z: 0 },
      rotation: { x: 0, y: 0, z: (i * Math.PI) / w.bars },
      color: w.woodDark,
    });
  }
  // The hub stands along z (out of the wall), with a brass cap on its front.
  kit.cylinder("timber", {
    radiusTop: w.hubRadius,
    radiusBottom: w.hubRadius,
    height: w.depth,
    segments: w.hubSegments,
    at: { x: 0, y, z: -w.depth / HALF },
    rotation: { x: QUARTER_TURN, y: 0, z: 0 },
    color: w.wood,
  });
  kit.cylinder("flat", {
    radiusTop: w.hubRadius * WHEEL_CAP_SHARE,
    radiusBottom: w.hubRadius * WHEEL_CAP_SHARE,
    height: LAYER * HALF,
    segments: w.hubSegments,
    at: { x: 0, y, z: w.depth / HALF },
    rotation: { x: QUARTER_TURN, y: 0, z: 0 },
    color: w.brass,
  });
}

/** A model sailing ship on its stand, its length along x, lifted by `item.y`. */
export function buildShipModel(kit: RoomKit, item: ShipModelItem): void {
  const s = ROOM_PROPS.shipModel;
  const length = item.length;
  const beam = length * s.beam;
  const hullHeight = length * s.hullHeight;
  const hullLength = length * s.hullLength;
  const standHeight = s.standHeight;
  const hullY = item.y + standHeight + hullHeight / HALF;
  const deckY = item.y + standHeight + hullHeight;

  kit.box("timber", {
    size: { x: length * s.standLength, y: standHeight, z: beam * SHIP_STAND_WIDTH },
    at: { x: 0, y: item.y + standHeight / HALF, z: 0 },
    color: s.stand,
  });
  kit.box("flat", {
    size: { x: hullLength, y: hullHeight, z: beam },
    at: { x: 0, y: hullY, z: 0 },
    color: s.hull,
  });
  // The bow: a square prism turned a quarter of a quarter turn, so one edge points forward.
  const bow = beam / Math.SQRT2;
  kit.box("flat", {
    size: { x: bow, y: hullHeight, z: bow },
    at: { x: hullLength / HALF, y: hullY, z: 0 },
    rotation: { x: 0, y: QUARTER_TURN / HALF, z: 0 },
    color: s.hull,
  });
  kit.box("flat", {
    size: { x: hullLength * SHIP_DECK_SHARE, y: SHIP_DECK_HEIGHT, z: beam * SHIP_DECK_SHARE },
    at: { x: 0, y: deckY, z: 0 },
    color: s.deck,
  });

  const sailWidth = length * s.sail.width;
  for (const mast of s.masts) {
    const height = length * mast.height;
    const x = length * mast.x;
    kit.cylinder("timber", {
      radiusTop: length * s.mastRadius,
      radiusBottom: length * s.mastRadius,
      height,
      segments: s.mastSegments,
      at: { x, y: deckY, z: 0 },
      color: s.stand,
    });
    const top = deckY + height * s.sail.top;
    const bottom = deckY + height * s.sail.bottom;
    const sail: [number, number][] = [
      [x - sailWidth / HALF, bottom],
      [x + sailWidth / HALF, bottom],
      [x + (sailWidth / HALF) * WHEEL_SPOKE_DEPTH, top],
      [x - (sailWidth / HALF) * WHEEL_SPOKE_DEPTH, top],
    ];
    // A sail is seen from both sides: once facing +z, once (turned about the mast) facing -z.
    kit.polygon("flat", sail, LAYER, s.sailColor);
    kit.withFrame(
      new Matrix4()
        .makeTranslation(x, 0, 0)
        .multiply(new Matrix4().makeRotationY(Math.PI))
        .multiply(new Matrix4().makeTranslation(-x, 0, 0)),
      () => kit.polygon("flat", sail, LAYER, s.sailColor),
    );
  }
}

/**
 * An open laptop on a desk top (at `at`, turned by `yawDeg`): the base with its keys and the lid
 * leaning back, its screen glowing towards the front of the desk.
 */
export function addLaptop(kit: RoomKit, at: Vec3, yawDeg: number): void {
  const l = ROOM_PROPS.laptop;
  const place = new Matrix4()
    .makeTranslation(at.x, at.y, at.z)
    .multiply(new Matrix4().makeRotationY(degToRad(yawDeg)));
  kit.withFrame(place, () => {
    kit.box("flat", {
      size: { x: l.width, y: l.thickness, z: l.depth },
      at: { x: 0, y: l.thickness / HALF, z: 0 },
      color: l.body,
    });
    kit.box("flat", {
      size: { x: l.width * LAPTOP_KEYS_WIDTH, y: LAYER, z: l.depth * l.keysShare },
      at: { x: 0, y: l.thickness + LAYER / HALF, z: l.depth * LAPTOP_KEYS_SET },
      color: l.keys,
    });
    // The lid turns about the back edge of the base and leans back from upright.
    const hinge = new Matrix4()
      .makeTranslation(0, l.thickness, -l.depth / HALF)
      .multiply(new Matrix4().makeRotationX(-degToRad(l.tiltDeg)));
    kit.withFrame(hinge, () => {
      kit.box("flat", {
        size: { x: l.width, y: l.depth, z: l.thickness / HALF },
        at: { x: 0, y: l.depth / HALF, z: 0 },
        color: l.body,
      });
      kit.box("glass", {
        size: { x: l.width - l.bezel * HALF, y: l.depth - l.bezel * HALF, z: LAYER },
        at: { x: 0, y: l.depth / HALF, z: l.thickness / (HALF * HALF) + LAYER / HALF },
        color: l.glow,
      });
    });
  });
}
