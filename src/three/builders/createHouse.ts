import {
  ExtrudeGeometry,
  Group,
  Shape,
  type BufferGeometry,
  type Matrix4,
  type Object3D,
} from "three";

import { HOUSE, type HouseVariant } from "@/config/builders";
import { DOOR_FRONT_DISTANCE } from "@/config/world";
import type { Vec3 } from "@/lib/geometry";

import { bakeAo, prepare } from "@/three/geometry/attributes";
import { MeshBatch } from "@/three/geometry/batch";
import { mergeOrThrow } from "@/three/geometry/merge";
import { mulberry32 } from "@/three/geometry/rng";
import { placementMatrix } from "@/three/geometry/shapes";
import { sliceAtHeights } from "@/three/geometry/slice";
import type { MaterialSet } from "@/three/materials/createMaterialSet";

import { ANCHORS, createAnchor, houseGroupName } from "./contract";
import { addHangingLantern } from "./createLantern";
import { addChimney } from "./parts/chimney";
import { addDoorFrame, addDoorGlow, createDoorLeaf, frontWallMatrix } from "./parts/door";
import { addFlag } from "./parts/flag";
import { addRoof, gableRise, type RoofInfo } from "./parts/roof";
import { addIvy, addWindowBoxes, cornerLanternMatrix, type HouseFloraSpec } from "./parts/flora";
import { block, styled } from "./parts/style";
import { houseAoLevels, houseFootAo, houseWallAo, type HouseAoSpec } from "./parts/houseAo";
import { addGableWindow, addWall, type WallSpec } from "./parts/wall";

export interface HouseOptions extends HouseVariant {
  /** House id: names the group ("house:<id>"). */
  id: string;
  /** Ground plan: width along x (the facade), depth along z (front is +z). */
  footprint: { width: number; depth: number };
}

const { storeyHeight: STOREY, plinth: PLINTH, jetty: JETTY, flag: FLAG } = HOUSE;
const QUARTER_TURN = Math.PI / 2;
const QUARTER = 1 / 2 / 2;
/** The ivy and the flower boxes use their own random stream, this far from the house seed. */
const FLORA_SEED_OFFSET = 1009;

/** Wall and gable of the top storey as one extrusion (ridge along z), centred on the origin. */
function gableShell(span: number, length: number, wallHeight: number, rise: number) {
  const shape = new Shape();
  shape.moveTo(-span / 2, 0);
  shape.lineTo(span / 2, 0);
  shape.lineTo(span / 2, wallHeight);
  shape.lineTo(0, wallHeight + rise);
  shape.lineTo(-span / 2, wallHeight);
  shape.closePath();
  const geometry = new ExtrudeGeometry(shape, { depth: length, bevelEnabled: false });
  return geometry.translate(0, 0, -length / 2);
}

/** Where the chimney stands, for each kind of roof (it straddles the ridge or sits on a slope). */
function chimneyPosition(
  options: HouseOptions,
  upper: { width: number; depth: number; centerZ: number },
  roof: RoofInfo,
): { x: number; z: number } {
  const side = options.chimney === "left" ? -1 : 1;
  if (options.roof === "hip") {
    return roof.ridgeAxis === "x"
      ? { x: (side * roof.ridgeHalf) / 2, z: upper.centerZ }
      : { x: 0, z: upper.centerZ + (side * roof.ridgeHalf) / 2 };
  }
  if (options.roofAxis === "z") {
    return { x: side * upper.width * QUARTER, z: upper.centerZ - upper.depth * QUARTER };
  }
  const inset = HOUSE.chimney.width + HOUSE.chimney.width / 2;
  return { x: side * (upper.width / 2 - inset), z: upper.centerZ };
}

/** A house built in small steps: run every step in order, then take the finished group. */
export interface HouseBuild {
  /** Each step is a slice of the work (the heaviest are the walls and the baked occlusion). */
  steps: readonly (() => void)[];
  /** The finished house; only valid once all steps ran. */
  result: () => Group;
}

/**
 * A half-timbered Mediterranean house: stone plinth, plaster walls (one gable extrusion for the
 * top storey, an overhanging upper floor when `jetty`), terracotta roof (gable or hip) with ridge,
 * timber frame, glowing windows with shutters, flower boxes and ivy, a door on its own hinge pivot,
 * chimney, flag and hanging lanterns.
 *
 * Five merged meshes (walls, timber, roof, stone, glass) plus the door: six draw calls. The door
 * sits on the front (+z) side at x = 0; `anchor:door` is on the wall surface in front of it and
 * `anchor:doorFront` is DOOR_FRONT_DISTANCE further out, both derived from the same footprint and
 * constant as config/world.ts.
 *
 * The work is split into steps (`startHouse`) so the staged world build can spread one house over
 * several tasks; `createHouse` runs them all at once.
 */
export function startHouse(options: HouseOptions, mats: MaterialSet): HouseBuild {
  const { footprint, floors, palette } = options;
  const { width, depth } = footprint;
  const random = mulberry32(options.seed);
  // Ivy and boxes draw from their own stream: they must not change the window brightness of a seed.
  const floraSpec: HouseFloraSpec = {
    width,
    depth,
    floors,
    overhang: options.jetty && floors > 1 ? JETTY.overhang : 0,
    random: mulberry32(options.seed + FLORA_SEED_OFFSET),
  };
  const wallTop = floors * STOREY;
  const overhang = floraSpec.overhang;
  const upper = { width, depth: depth + overhang, centerZ: overhang / 2 };
  const topFloorY = (floors - 1) * STOREY;

  const batches = {
    walls: new MeshBatch(),
    timber: new MeshBatch(),
    roof: new MeshBatch(),
    stone: new MeshBatch(),
    glass: new MeshBatch(),
  };
  /** Ivy and blossoms: merged into the walls after the baked occlusion. */
  const leaves: BufferGeometry[] = [];
  const gable = options.roof === "gable";
  const ridgeAlongX = options.roofAxis === "x";
  const span = ridgeAlongX ? upper.depth : upper.width;
  const rise = gable ? gableRise(span) : 0;
  let roof: RoofInfo | undefined;
  let flagCentre: Vec3 = { x: 0, y: 0, z: upper.centerZ };
  let chimneyTop: Vec3 = { x: 0, y: 0, z: upper.centerZ };
  const meshes: Object3D[] = [];

  function wall(length: number, matrix: Matrix4, storey: number, hasDoor: boolean): WallSpec {
    return {
      length,
      matrix,
      storey,
      hasDoor: hasDoor && storey === 0,
      jettied: storey > 0 && overhang > 0,
      palette,
      random,
    };
  }

  /** Plinth and the wall volumes. */
  const shell = () => {
    batches.stone.add(
      block({
        size: {
          x: width + PLINTH.overhang * 2,
          y: PLINTH.height,
          z: depth + PLINTH.overhang * 2,
        },
        at: { x: 0, y: PLINTH.height / 2, z: 0 },
        surface: "stone",
        color: palette.stone,
        omit: ["ny"],
      }),
    );
    if (floors > 1) {
      batches.walls.add(
        block({
          size: { x: width, y: STOREY * (floors - 1), z: depth },
          at: { x: 0, y: (STOREY * (floors - 1)) / 2, z: 0 },
          surface: "plaster",
          color: palette.plaster,
          omit: ["ny", "py"],
        }),
      );
    }
    if (gable) {
      const body = gableShell(span, ridgeAlongX ? upper.width : upper.depth, STOREY, rise);
      if (ridgeAlongX) body.rotateY(QUARTER_TURN);
      body.translate(0, topFloorY, upper.centerZ);
      batches.walls.add(styled(prepare(body), "plaster", palette.plaster));
    } else {
      batches.walls.add(
        block({
          size: { x: upper.width, y: STOREY, z: upper.depth },
          at: { x: 0, y: topFloorY + STOREY / 2, z: upper.centerZ },
          surface: "plaster",
          color: palette.plaster,
          omit: overhang > 0 ? [] : ["ny"],
        }),
      );
    }
  };

  /** Walls: timber frame, windows, door opening. The back wall stays plain (never seen). */
  const storeyWalls = (storey: number) => () => {
    const lean = storey > 0 ? overhang : 0;
    const y = storey * STOREY;
    const isTop = storey === floors - 1;
    const specs: { spec: WallSpec; gableEnd: boolean }[] = [
      {
        spec: wall(width, frontWallMatrix(depth, y, lean), storey, true),
        gableEnd: !ridgeAlongX,
      },
      {
        spec: wall(depth + lean, sideMatrix(width / 2, y, lean, QUARTER_TURN), storey, false),
        gableEnd: ridgeAlongX,
      },
      {
        spec: wall(depth + lean, sideMatrix(-width / 2, y, lean, -QUARTER_TURN), storey, false),
        gableEnd: ridgeAlongX,
      },
    ];
    for (const { spec, gableEnd } of specs) {
      addWall(spec, batches);
      if (isTop && gable && gableEnd) addGableWindow(spec, batches, rise, span);
    }
  };

  /** Jetty brackets, roof, door frame, chimney, flag, lanterns, flower boxes and ivy. */
  const trim = () => {
    if (overhang > 0) {
      const count = Math.floor(width / JETTY.bracketSpacing) + 1;
      for (let i = 0; i < count; i += 1) {
        const u =
          count === 1
            ? 0
            : -width / 2 +
              ((width - JETTY.bracketWidth) * i) / (count - 1) +
              JETTY.bracketWidth / 2;
        batches.timber.add(
          block({
            size: { x: JETTY.bracketWidth, y: JETTY.bracketHeight, z: overhang },
            at: { x: u, y: STOREY - JETTY.bracketHeight / 2, z: depth / 2 + overhang / 2 },
            surface: "timber",
            color: palette.timber,
            omit: ["nz", "py"],
          }),
        );
      }
    }

    const built = addRoof(
      {
        kind: options.roof,
        axis: options.roofAxis,
        width: upper.width,
        depth: upper.depth,
        centerZ: upper.centerZ,
        wallTop,
        color: palette.roof,
      },
      batches.roof,
    );
    roof = built;

    addDoorFrame(batches.stone, frontWallMatrix(depth), palette);
    addDoorGlow(batches.glass, frontWallMatrix(depth));

    const ridgeCentre = { x: 0, z: upper.centerZ };
    chimneyTop = options.chimney
      ? addChimney(
          batches.stone,
          palette,
          chimneyPosition(options, upper, built),
          wallTop,
          built.ridgeY,
        )
      : { x: ridgeCentre.x, y: built.ridgeY, z: ridgeCentre.z };
    flagCentre = options.flag
      ? addFlag(batches, palette, ridgeCentre, built.ridgeY)
      : { x: ridgeCentre.x, y: built.ridgeY, z: ridgeCentre.z };

    if (options.harbourLantern) {
      addHangingLantern(
        batches,
        placementMatrix({
          position: { x: HOUSE.wallLantern.lateral, y: HOUSE.wallLantern.height, z: depth / 2 },
        }),
      );
    }
    if (options.cornerLanterns) {
      for (const side of [-1, 1] as const) {
        addHangingLantern(batches, cornerLanternMatrix(floraSpec, side));
      }
    }
    if (options.windowBoxes) addWindowBoxes(batches.timber, leaves, floraSpec, palette);
    if (options.ivyColumns > 0) addIvy(leaves, floraSpec, options.ivyColumns);
  };

  /** The walls: cut and darkened by the baked occlusion, then merged with the ivy and blossoms. */
  const wallMesh = () => {
    if (!roof) throw new Error("The house roof is built before the meshes");
    const ao: HouseAoSpec = {
      wallTop,
      storeyHeight: STOREY,
      depth,
      overhang,
      roofKind: options.roof,
      ridgeAxis: roof.ridgeAxis,
    };
    const darkenWalls = (merged: BufferGeometry) => {
      const darkened = bakeAo(sliceAtHeights(merged, houseAoLevels(ao)), (position, normal) =>
        houseWallAo(position, normal, ao),
      );
      return leaves.length === 0 ? darkened : mergeOrThrow([darkened, ...leaves], "walls");
    };
    meshes.push(
      batches.walls.toMesh("walls", mats.plaster, { cast: true, receive: true }, darkenWalls),
    );
  };

  const otherMeshes = () => {
    const darkenFoot = (merged: BufferGeometry) => bakeAo(merged, houseFootAo);
    meshes.push(
      batches.timber.toMesh("timber", mats.timber, { cast: true, receive: true }),
      batches.roof.toMesh("roof", mats.roof, { cast: true, receive: true }),
      batches.stone.toMesh("stone", mats.stone, { cast: true, receive: true }, darkenFoot),
      batches.glass.toMesh("glass", mats.glass),
      createDoorLeaf(depth, palette, mats),
    );
  };

  const steps = [
    shell,
    ...Array.from({ length: floors }, (_, storey) => storeyWalls(storey)),
    trim,
    wallMesh,
    otherMeshes,
  ];

  const result = (): Group => {
    if (!roof) throw new Error("The house is not finished: run every step first");
    const group = new Group();
    group.name = houseGroupName(options.id);
    group.add(...meshes);
    group.add(
      createAnchor(ANCHORS.door, { x: 0, y: 0, z: depth / 2 }),
      createAnchor(ANCHORS.doorFront, { x: 0, y: 0, z: depth / 2 + DOOR_FRONT_DISTANCE }),
      createAnchor(ANCHORS.label, {
        x: 0,
        // Above the flag pole too, so the plaque never hangs over the flag.
        y: roof.ridgeY + (options.flag ? FLAG.poleHeight : 0) + HOUSE.labelClearance,
        z: depth / 2,
      }),
      createAnchor(ANCHORS.flag, flagCentre),
      createAnchor(ANCHORS.chimney, chimneyTop),
    );
    return group;
  };

  return { steps, result };
}

/** A whole house at once (all steps in a row). */
export function createHouse(options: HouseOptions, mats: MaterialSet): Group {
  const build = startHouse(options, mats);
  for (const step of build.steps) step();
  return build.result();
}

/** Frame of a side wall: on the side of the house, turned a quarter, centred on the upper floor's z. */
function sideMatrix(x: number, y: number, lean: number, turn: number): Matrix4 {
  return placementMatrix({
    position: { x, y, z: lean / 2 },
    rotation: { x: 0, y: turn, z: 0 },
  });
}
