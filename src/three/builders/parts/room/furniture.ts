import { ROOM_PROPS, type DeskThing, type RoomItem } from "@/config/rooms";
import { degToRad } from "@/lib/geometry";

import type { Random } from "@/three/geometry/rng";

import { addLaptop } from "./cvProps";
import type { RoomKit } from "./kit";
import {
  addBookStack,
  addInkwell,
  addLetterPile,
  addMug,
  addOpenBook,
  addPapers,
  addTableLantern,
} from "./smallProps";

export type DeskItem = Extract<RoomItem, { kind: "desk" }>;
export type ChairItem = Extract<RoomItem, { kind: "chair" }>;
export type ChestItem = Extract<RoomItem, { kind: "chest" }>;

const HALF = 2;
const QUARTER_TURN = Math.PI / HALF;
const LEG_INSET = 0.05;
const DRAWER_MARGIN = 0.03;
const DRAWER_PROUD = 0.015;
const DRAWER_THICKNESS = 0.03;
const KNOB_SIZE = 0.035;
const BACK_PANEL_THICKNESS = 0.03;
const BACK_PANEL_SHARE = 0.55;
const BACK_PANEL_INSET = 0.1;
const TOP_OVERHANG = 0.03;
const LETTER_PILE_LIFT = 0.0;
const STOOL_LEG_SPREAD = 0.62;
const STOOL_RING_LIFT = 0.18;
const STOOL_CUSHION = 0.9;
const STOOL_RING = 1.1;
const ARM_REST_OVERHANG = 0.04;
const BACK_THICKNESS = 0.18;
const CUSHION_INSET = 0.1;
const CHEST_BAND_FIT = 0.02;
const LID_SEGMENTS = 10;
const LOCK_SIZE = 0.07;

export interface PlantSpot {
  x: number;
  y: number;
  z: number;
  bloom: string;
}

/** A desk against its back (local z = -depth / 2): top, legs, a drawer pedestal and the things on it. */
export function buildDesk(kit: RoomKit, item: DeskItem, random: Random): PlantSpot[] {
  const { desk } = ROOM_PROPS;
  const { width } = item;
  const legHeight = desk.height - desk.top;

  kit.box("timber", {
    size: { x: width + TOP_OVERHANG * HALF, y: desk.top, z: desk.depth + TOP_OVERHANG },
    at: { x: 0, y: desk.height - desk.top / HALF, z: TOP_OVERHANG / HALF },
    color: desk.topWood,
  });

  // A pedestal with drawers on the right, two legs and a back panel on the left.
  const pedestalDepth = desk.depth - desk.modestyInset;
  kit.box("timber", {
    size: { x: desk.pedestalWidth, y: legHeight, z: pedestalDepth },
    at: {
      x: width / HALF - desk.pedestalWidth / HALF - LEG_INSET / HALF,
      y: legHeight / HALF,
      z: -desk.modestyInset / HALF,
    },
    color: desk.wood,
    omit: ["ny"],
  });
  const drawerHeight = (legHeight - DRAWER_MARGIN * (desk.drawers + 1)) / desk.drawers;
  const frontZ = -desk.modestyInset / HALF + pedestalDepth / HALF;
  const pedestalX = width / HALF - desk.pedestalWidth / HALF - LEG_INSET / HALF;
  for (let i = 0; i < desk.drawers; i += 1) {
    const y = DRAWER_MARGIN + drawerHeight / HALF + i * (drawerHeight + DRAWER_MARGIN);
    kit.box("timber", {
      size: { x: desk.pedestalWidth - DRAWER_MARGIN * HALF, y: drawerHeight, z: DRAWER_THICKNESS },
      at: { x: pedestalX, y, z: frontZ + DRAWER_PROUD },
      color: desk.drawer,
    });
    kit.box("flat", {
      size: { x: KNOB_SIZE, y: KNOB_SIZE, z: KNOB_SIZE },
      at: { x: pedestalX, y, z: frontZ + DRAWER_PROUD + DRAWER_THICKNESS },
      color: desk.knob,
    });
  }
  const legX = -width / HALF + desk.legSize / HALF + LEG_INSET;
  for (const side of [-1, 1]) {
    kit.box("timber", {
      size: { x: desk.legSize, y: legHeight, z: desk.legSize },
      at: {
        x: legX,
        y: legHeight / HALF,
        z: side * (desk.depth / HALF - desk.legSize / HALF - LEG_INSET),
      },
      color: desk.wood,
      omit: ["ny"],
    });
  }
  const panelWidth = width - desk.pedestalWidth - desk.legSize * HALF - LEG_INSET * HALF;
  kit.box("timber", {
    size: { x: panelWidth, y: legHeight * BACK_PANEL_SHARE, z: BACK_PANEL_THICKNESS },
    at: {
      x: legX + desk.legSize / HALF + panelWidth / HALF,
      y: legHeight * (1 - BACK_PANEL_SHARE / HALF),
      z: -desk.depth / HALF + BACK_PANEL_INSET,
    },
    color: desk.wood,
  });

  return desktopThings(kit, item.things, { width, depth: desk.depth, top: desk.height }, random);
}

/** A tabletop for `things` to stand on: its size and the height of its top (a desk's own or a model's). */
export interface Tabletop {
  width: number;
  depth: number;
  top: number;
}

/**
 * The small things standing on a table top (`u`, `v` are shares of its width and depth, from its
 * middle); returns the plants, which the room builds as prototypes of their own.
 */
export function desktopThings(
  kit: RoomKit,
  things: readonly DeskThing[],
  tabletop: Tabletop,
  random: Random,
): PlantSpot[] {
  const { width, depth, top } = tabletop;
  const plants: PlantSpot[] = [];
  for (const thing of things) {
    const at = { x: thing.u * width, y: top, z: thing.v * depth };
    switch (thing.thing) {
      case "lantern":
        addTableLantern(kit, at);
        break;
      case "books":
        addBookStack(kit, random, at, thing.count, thing.yawDeg);
        break;
      case "openBook":
        addOpenBook(kit, at, thing.yawDeg);
        break;
      case "inkwell":
        addInkwell(kit, at);
        break;
      case "papers":
        addPapers(kit, at, thing.yawDeg);
        break;
      case "letters":
        addLetterPile(
          kit,
          random,
          { ...at, y: at.y + LETTER_PILE_LIFT },
          thing.yawDeg,
          thing.count,
        );
        break;
      case "plant":
        plants.push({ ...at, bloom: thing.bloom });
        break;
      case "mug":
        addMug(kit, at);
        break;
      case "laptop":
        addLaptop(kit, at, thing.yawDeg);
        break;
    }
  }
  return plants;
}

/** A stool or an armchair facing +z. */
export function buildChair(kit: RoomKit, item: ChairItem): void {
  const { stool, armchair } = ROOM_PROPS.chair;
  if (item.style === "stool") {
    const legHeight = stool.height - stool.seat;
    kit.cylinder("timber", {
      radiusTop: stool.radius,
      radiusBottom: stool.radius,
      height: stool.seat,
      segments: LID_SEGMENTS,
      at: { x: 0, y: legHeight, z: 0 },
      color: stool.wood,
    });
    kit.cylinder("flat", {
      radiusTop: stool.radius * STOOL_CUSHION,
      radiusBottom: stool.radius * STOOL_CUSHION,
      height: stool.seat / HALF,
      segments: LID_SEGMENTS,
      at: { x: 0, y: legHeight + stool.seat, z: 0 },
      color: item.cushion,
    });
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        kit.box("timber", {
          size: { x: stool.leg, y: legHeight, z: stool.leg },
          at: {
            x: sx * stool.radius * STOOL_LEG_SPREAD,
            y: legHeight / HALF,
            z: sz * stool.radius * STOOL_LEG_SPREAD,
          },
          color: stool.wood,
          omit: ["ny"],
        });
      }
    }
    kit.cylinder("timber", {
      radiusTop: stool.radius * STOOL_RING,
      radiusBottom: stool.radius * STOOL_RING,
      height: stool.leg / HALF,
      segments: LID_SEGMENTS,
      at: { x: 0, y: legHeight * STOOL_RING_LIFT, z: 0 },
      color: stool.wood,
    });
    return;
  }

  const a = armchair;
  const seatTop = a.seatHeight;
  const frameHeight = seatTop - a.cushionThickness;
  kit.box("timber", {
    size: { x: a.width, y: frameHeight, z: a.depth },
    at: { x: 0, y: frameHeight / HALF, z: 0 },
    color: a.wood,
    omit: ["ny"],
  });
  for (const side of [-1, 1]) {
    kit.box("flat", {
      size: { x: a.arm.width, y: a.arm.height, z: a.depth + ARM_REST_OVERHANG },
      at: {
        x: (side * (a.width - a.arm.width)) / HALF,
        y: seatTop + a.arm.height / HALF - a.cushionThickness,
        z: 0,
      },
      color: item.cushion,
    });
  }
  kit.box("flat", {
    size: { x: a.width - a.arm.width * HALF, y: a.cushionThickness, z: a.depth - CUSHION_INSET },
    at: { x: 0, y: seatTop - a.cushionThickness / HALF, z: CUSHION_INSET / HALF },
    color: item.cushion,
  });
  kit.box("flat", {
    size: { x: a.width, y: a.backHeight, z: BACK_THICKNESS },
    at: {
      x: 0,
      y: seatTop - a.cushionThickness + a.backHeight / HALF,
      z: -a.depth / HALF + BACK_THICKNESS / HALF,
    },
    rotation: { x: -degToRad(a.backTiltDeg), y: 0, z: 0 },
    color: item.cushion,
  });
}

/** A chest with a rounded lid, iron bands and a lock; `y` lifts it (a chest on a chest). */
export function buildChest(kit: RoomKit, item: ChestItem): void {
  const { chest } = ROOM_PROPS;
  const { width } = item;
  const radius = chest.depth / HALF;
  kit.box("timber", {
    size: { x: width, y: chest.bodyHeight, z: chest.depth },
    at: { x: 0, y: item.y + chest.bodyHeight / HALF, z: 0 },
    color: chest.wood,
    omit: ["ny"],
  });
  // The lid: a cylinder lying along x, squashed to the lid's rise; its lower half hides in the body.
  const lidBase = item.y + chest.bodyHeight;
  kit.cylinder("timber", {
    radiusTop: radius,
    radiusBottom: radius,
    height: width,
    segments: LID_SEGMENTS,
    at: { x: width / HALF, y: lidBase, z: 0 },
    rotation: { x: 0, y: 0, z: QUARTER_TURN },
    scale: { x: chest.lidRise / radius, y: 1, z: 1 },
    color: chest.lid,
  });
  for (const side of [-1, 1]) {
    const x = (side * (width - chest.bandInset * HALF)) / HALF;
    kit.box("flat", {
      size: {
        x: chest.bandWidth,
        y: chest.bodyHeight + CHEST_BAND_FIT,
        z: chest.depth + CHEST_BAND_FIT,
      },
      at: { x, y: item.y + chest.bodyHeight / HALF, z: 0 },
      color: chest.band,
    });
    kit.cylinder("flat", {
      radiusTop: radius + CHEST_BAND_FIT,
      radiusBottom: radius + CHEST_BAND_FIT,
      height: chest.bandWidth,
      segments: LID_SEGMENTS,
      at: { x: x + chest.bandWidth / HALF, y: lidBase, z: 0 },
      rotation: { x: 0, y: 0, z: QUARTER_TURN },
      scale: { x: chest.lidRise / radius, y: 1, z: 1 },
      color: chest.band,
    });
  }
  kit.box("flat", {
    size: { x: LOCK_SIZE, y: LOCK_SIZE * HALF, z: CHEST_BAND_FIT },
    at: { x: 0, y: lidBase - LOCK_SIZE / HALF, z: radius + CHEST_BAND_FIT / HALF },
    color: chest.lock,
  });
}
