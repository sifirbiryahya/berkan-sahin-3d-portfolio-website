import { Color, Matrix4, Mesh, type BufferGeometry, type Group } from "three";

import { ROOM_PROPS, ROOM_SHELL, type RoomItem, type RoomPreset } from "@/config/rooms";
import type { PropSpot } from "@/config/props";

import { instanceMatrix } from "@/three/geometry/instantiate";
import { mulberry32, type Random } from "@/three/geometry/rng";
import type { MaterialSet } from "@/three/materials/createMaterialSet";

import { createClutter } from "./createClutter";
import { createPlanter } from "./createPlanter";
import { resolvePlacement, wallOpenings, type Placement } from "./roomLayout";
import { buildBookcase } from "./parts/room/bookcase";
import {
  buildProjector,
  buildScreenCase,
  buildShipModel,
  buildShipWheel,
} from "./parts/room/cvProps";
import { buildGlobe, buildRug } from "./parts/room/decor";
import { buildChair, buildChest, buildDesk } from "./parts/room/furniture";
import { RoomKit } from "./parts/room/kit";
import { buildShell, type ShellOptions } from "./parts/room/shell";
import { addFloorLantern, addLetterBasket, addWallLantern } from "./parts/room/smallProps";
import {
  buildBanner,
  buildFrame,
  buildMailbox,
  buildPhotoBoard,
  buildPhotoString,
  buildPolaroid,
} from "./parts/room/wallArt";
import { buildWindow, windowPlantSpots } from "./parts/room/window";

export interface RoomOptions {
  preset: RoomPreset;
  /**
   * True builds the room the visitor walks in (docs/adr/0013): the window's view hangs right behind
   * the wall instead of far away (an eye walks up to it).
   */
  walkable?: boolean;
  /**
   * What the shell has besides the floor, the ceiling and the three preset walls: the walkable
   * room is closed by a front wall with a door and leaves bare plaster under its projection
   * (docs/adr/0014). The offline picture has neither.
   */
  shell?: ShellOptions;
}

/** A potted plant to add after the batches are merged (it is a prototype group of its own). */
interface PlantRequest {
  frame: Matrix4;
  at: { x: number; y: number; z: number };
  scale: number;
  bloom: string;
}

const PLANT_SEED_BASE = 600;
const WINDOW_PLANT_SCALE = 0.45;
const DESK_PLANT_SCALE = 0.4;

/** Multiply every vertex colour of a geometry by `gain`. */
function scaleColors(geometry: BufferGeometry, gain: number): void {
  const color = geometry.getAttribute("color");
  for (let i = 0; i < color.count; i += 1) {
    color.setXYZ(i, color.getX(i) * gain, color.getY(i) * gain, color.getZ(i) * gain);
  }
  color.needsUpdate = true;
}

/** Multiply every vertex colour of a geometry by a tint (keeps the shading painted into it). */
function tintColors(geometry: BufferGeometry, tint: Color): void {
  const color = geometry.getAttribute("color");
  for (let i = 0; i < color.count; i += 1) {
    color.setXYZ(i, color.getX(i) * tint.r, color.getY(i) * tint.g, color.getZ(i) * tint.b);
  }
  color.needsUpdate = true;
}

function plantGroup(request: PlantRequest, index: number, mats: MaterialSet): Group {
  const group = createPlanter(PLANT_SEED_BASE + index, mats, "room");
  // The roses are white (shaded) in the prototype: tint them the colour this plant should have.
  // Foliage and blossoms are darkened so the bloom of the lanterns and the window does not pick
  // them up (a lit leaf would otherwise glow neon).
  const { foliageGain, blossomGain } = ROOM_PROPS.plant;
  group.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    if (object.name === "blossoms") {
      tintColors(object.geometry, new Color(request.bloom).multiplyScalar(blossomGain));
    } else if (object.name === "foliage") {
      scaleColors(object.geometry, foliageGain);
    }
  });
  const matrix = request.frame
    .clone()
    .multiply(new Matrix4().makeTranslation(request.at.x, request.at.y, request.at.z))
    .multiply(new Matrix4().makeScale(request.scale, request.scale, request.scale));
  group.applyMatrix4(matrix);
  group.name = `plant:${index}`;
  return group;
}

/**
 * An interior room (docs/design/02-05) built from a preset: the shell with panelling, posts and
 * beams, a window with a painted sea behind it, furniture, books, lanterns and wall art. Everything
 * is merged by material (one mesh per material) and uses the shared `MaterialSet`; lanterns and
 * candles are marked with "anchor:lamp" objects so a renderer can put lights there. Built once,
 * offline: `scripts/render-interiors.mjs` photographs it for the page backgrounds.
 */
export function createRoom(options: RoomOptions, mats: MaterialSet): Group {
  const { preset, walkable = false, shell = {} } = options;
  const kit = new RoomKit();
  const random = mulberry32(preset.seed);
  buildShell(kit, ROOM_SHELL, wallOpenings(ROOM_SHELL, preset.items), shell);

  const plants: PlantRequest[] = [];
  const clutter: Record<"barrels" | "crates" | "stacks" | "sacks", PropSpot[]> = {
    barrels: [],
    crates: [],
    stacks: [],
    sacks: [],
  };

  for (const item of preset.items) {
    const placement = resolvePlacement(ROOM_SHELL, item);
    kit.frame = instanceMatrix({ x: placement.x, y: 0, z: placement.z }, placement.yawDeg);
    buildItem(kit, item, placement, preset, random, plants, clutter, walkable);
  }
  kit.frame = new Matrix4();

  const group = kit.toGroup(mats);
  group.name = `room:${preset.id}`;
  if (Object.values(clutter).some((list) => list.length > 0)) {
    group.add(
      createClutter(
        {
          barrels: clutter.barrels,
          crates: clutter.crates,
          stacks: clutter.stacks,
          sacks: clutter.sacks,
        },
        mats,
      ),
    );
  }
  plants.forEach((request, index) => group.add(plantGroup(request, index, mats)));
  return group;
}

function buildItem(
  kit: RoomKit,
  item: RoomItem,
  placement: Placement,
  preset: RoomPreset,
  random: Random,
  plants: PlantRequest[],
  clutter: Record<"barrels" | "crates" | "stacks" | "sacks", PropSpot[]>,
  walkable: boolean,
): void {
  const frame = kit.frame;
  const spot = (scale: number): PropSpot => ({
    x: placement.x,
    z: placement.z,
    yawDeg: placement.yawDeg,
    scale,
  });
  switch (item.kind) {
    case "window":
      buildWindow(kit, item, preset, walkable);
      windowPlantSpots(item).forEach((at, index) => {
        const bloom = item.plants[index];
        if (bloom === undefined) {
          throw new Error(`Window plant spot ${index} has no bloom colour in the preset`);
        }
        plants.push({ frame, at, scale: WINDOW_PLANT_SCALE, bloom });
      });
      break;
    case "desk":
      for (const plant of buildDesk(kit, item, random)) {
        plants.push({ frame, at: plant, scale: DESK_PLANT_SCALE, bloom: plant.bloom });
      }
      break;
    case "chair":
      buildChair(kit, item);
      break;
    case "bookcase":
      buildBookcase(kit, item, random);
      break;
    case "chest":
      buildChest(kit, item);
      break;
    case "rug":
      buildRug(kit, item);
      break;
    case "globe":
      buildGlobe(kit);
      break;
    case "polaroid":
      buildPolaroid(kit, item);
      break;
    case "banner":
      buildBanner(kit, item);
      break;
    case "frame":
      buildFrame(kit, item);
      break;
    case "photoBoard":
      buildPhotoBoard(kit, item);
      break;
    case "photoString":
      buildPhotoString(kit, item);
      break;
    case "mailbox":
      buildMailbox(kit, item);
      break;
    case "wallLantern":
      addWallLantern(kit, item.y);
      break;
    case "floorLantern":
      addFloorLantern(kit);
      break;
    case "plant":
      plants.push({ frame, at: { x: 0, y: item.y, z: 0 }, scale: item.scale, bloom: item.bloom });
      break;
    case "letterBasket":
      addLetterBasket(kit, random);
      break;
    case "barrel":
      clutter.barrels.push(spot(item.scale));
      break;
    case "crate":
      clutter.crates.push(spot(item.scale));
      break;
    case "stack":
      clutter.stacks.push(spot(item.scale));
      break;
    case "sack":
      clutter.sacks.push(spot(item.scale));
      break;
    case "screenCase":
      buildScreenCase(kit, item);
      break;
    case "projector":
      buildProjector(kit, item);
      break;
    case "shipWheel":
      buildShipWheel(kit, item);
      break;
    case "shipModel":
      buildShipModel(kit, item);
      break;
  }
}
