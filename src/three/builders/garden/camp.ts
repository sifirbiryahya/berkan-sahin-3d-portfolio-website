import { Vector3 } from "three";

import {
  FIRE_PIT,
  GARDEN_DECK,
  GARDEN_FALLBACK_COLORS,
  GARDEN_PLANTERS,
  PICNIC_TABLE,
  PLANTER_PLANTING,
  TOOL_CORNER,
  planterSize,
  type GardenPlanter,
} from "@/config/garden";
import { DISTRICT_MODELS } from "@/config/models";
import { modelSize } from "@/config/roomModels";
import { degToRad } from "@/lib/geometry";

import type { MeshBatch } from "@/three/geometry/batch";
import { instanceMatrix } from "@/three/geometry/instantiate";
import { between, mulberry32 } from "@/three/geometry/rng";
import { cylinderGeometry, place, placementMatrix } from "@/three/geometry/shapes";
import type { ModelSet } from "@/three/models/modelSet";

import { addAtlasModel, atlasModelReady } from "../atlasModels";
import { bulb } from "../lunapark/parts";
import { ball } from "../flowers/parts";
import { block, styled } from "../parts/style";
import { bar } from "../playground/parts";
import type { GardenBatches } from "./batches";
import { addGrassTuft } from "./plants";
import { stoneBlock } from "./parts";

const HALF = 1 / 2;
const QUARTER_TURN = Math.PI / 2;
const TAU = Math.PI * 2;
const GARDEN_MODELS = DISTRICT_MODELS.garden;

/** A box in the item's own frame, textured timber, placed by `matrix` when the batch takes it. */
function timber(
  batch: MeshBatch,
  size: { x: number; y: number; z: number },
  at: { x: number; y: number; z: number },
  color: string,
  matrix?: ReturnType<typeof instanceMatrix>,
): void {
  batch.add(block({ size, at, surface: "timber", color, omit: ["ny"] }), matrix);
}

/**
 * The dark timber deck of the fire-pit corner: a dark base and frame, and boards along x, each its
 * own shade of walnut.
 */
export function addDeck(batches: GardenBatches): void {
  const { box, height, frame, boardWidth, boardThickness, boardGap, colors, seed } = GARDEN_DECK;
  const random = mulberry32(seed);
  const width = box.maxX - box.minX;
  const depth = box.maxZ - box.minZ;
  const centre = { x: (box.minX + box.maxX) * HALF, z: (box.minZ + box.maxZ) * HALF };
  const boardHeight = boardThickness;
  // The base under the boards (the gaps between them show it dark) and the frame round the edge.
  timber(
    batches.timber,
    { x: width, y: height - boardHeight, z: depth },
    {
      x: centre.x,
      y: (height - boardHeight) * HALF,
      z: centre.z,
    },
    frame.color,
  );
  for (const side of [-1, 1]) {
    timber(
      batches.timber,
      { x: width, y: height, z: frame.width },
      {
        x: centre.x,
        y: height * HALF,
        z: centre.z + side * (depth - frame.width) * HALF,
      },
      frame.color,
    );
    timber(
      batches.timber,
      { x: frame.width, y: height, z: depth - frame.width * 2 },
      {
        x: centre.x + side * (width - frame.width) * HALF,
        y: height * HALF,
        z: centre.z,
      },
      frame.color,
    );
  }
  const inner = { x: width - frame.width * 2, z: depth - frame.width * 2 };
  const count = Math.floor(inner.z / boardWidth);
  const pitch = inner.z / count;
  for (let i = 0; i < count; i += 1) {
    const color = colors[Math.floor(random() * colors.length)] ?? frame.color;
    timber(
      batches.timber,
      { x: inner.x, y: boardHeight, z: pitch - boardGap },
      {
        x: centre.x,
        y: height - boardHeight * HALF,
        z: centre.z - inner.z * HALF + (i + HALF) * pitch,
      },
      color,
    );
  }
}

/** Three logs laid across each other in the pit, as a campfire's wood. */
function addLogs(batches: GardenBatches): void {
  const { logs, at } = FIRE_PIT;
  for (let i = 0; i < logs.count; i += 1) {
    const yaw = (i / logs.count) * Math.PI;
    batches.timber.add(
      styled(
        place(cylinderGeometry(logs.radius, logs.radius, logs.length, logs.sides), {
          rotation: { x: 0, y: yaw, z: QUARTER_TURN },
          position: { x: at.x, y: logs.height + i * logs.radius * logs.stack, z: at.z },
        }),
        "timber",
        logs.color,
      ),
    );
  }
}

/** Glowing embers scattered between the logs, on the glass material (so they shine at night). */
function addEmbers(batches: GardenBatches): void {
  const { at, embers } = FIRE_PIT;
  const random = mulberry32(embers.seed);
  for (let i = 0; i < embers.count; i += 1) {
    const angle = random() * TAU;
    // The square root spreads the lumps evenly over the disc instead of crowding its middle.
    const distance = Math.sqrt(random()) * embers.radius;
    batches.glass.add(
      bulb(
        {
          x: at.x + Math.cos(angle) * distance,
          y: embers.y + between(random, 0, embers.sizeM),
          z: at.z + Math.sin(angle) * distance,
        },
        embers.sizeM * between(random, embers.scale.min, embers.scale.max),
        embers.color,
      ),
    );
  }
}

/**
 * The fire pit: the Poly Haven stone ring (`stone-fire-pit`) when it is loaded; else a ring of stone
 * blocks round an ash bed. Either way three logs lie in it.
 */
export function addFirePit(batches: GardenBatches, models?: ModelSet): void {
  const { at, standIn, ash } = FIRE_PIT;
  if (atlasModelReady(models, GARDEN_MODELS.firePit) && models) {
    addAtlasModel(
      batches.atlas,
      models,
      GARDEN_MODELS.firePit,
      instanceMatrix({ x: at.x, y: 0, z: at.z }, 0),
    );
  } else {
    for (let i = 0; i < standIn.blocks; i += 1) {
      const angle = (i / standIn.blocks) * TAU;
      batches.stone.add(
        stoneBlock(
          standIn.size,
          {
            x: at.x + Math.cos(angle) * standIn.radius,
            z: at.z + Math.sin(angle) * standIn.radius,
          },
          -angle + QUARTER_TURN,
          i % 2 === 0 ? standIn.color : standIn.colorDark,
        ),
      );
    }
    batches.flat.add(
      styled(
        place(cylinderGeometry(ash.radius, ash.radius, ash.lift, ash.sides), {
          position: { x: at.x, y: 0, z: at.z },
        }),
        null,
        ash.color,
      ),
    );
  }
  addLogs(batches);
  addEmbers(batches);
}

/** The picnic table (timber): a top of boards, a bench each side and two trestles, built along x and turned. */
export function addPicnicTable(batches: GardenBatches): void {
  const { at, length, top, bench, leg, trestle, wood, woodDark } = PICNIC_TABLE;
  const matrix = instanceMatrix({ x: at.x, y: 0, z: at.z }, at.yawDeg);
  const boards = top.boards;
  const boardWidth = top.width / boards;
  for (let i = 0; i < boards; i += 1) {
    timber(
      batches.timber,
      { x: length, y: top.thickness, z: boardWidth - top.boardGap },
      {
        x: 0,
        y: top.height - top.thickness * HALF,
        z: (i - (boards - 1) * HALF) * boardWidth,
      },
      wood,
      matrix,
    );
  }
  const seatZ = top.width * HALF + bench.gap + bench.width * HALF;
  for (const side of [-1, 1]) {
    timber(
      batches.timber,
      { x: length, y: bench.thickness, z: bench.width },
      {
        x: 0,
        y: bench.seatHeight - bench.thickness * HALF,
        z: side * seatZ,
      },
      wood,
      matrix,
    );
  }
  // Two trestles: slanted legs from the bench's outer edge up to under the top, a beam across.
  const footZ = seatZ + bench.width * HALF;
  for (const end of [-1, 1]) {
    const x = end * (length * HALF - trestle.inset);
    for (const side of [-1, 1]) {
      batches.timber.add(
        bar(
          { x, y: 0, z: side * footZ },
          { x, y: top.height - top.thickness, z: side * top.width * HALF * trestle.topShare },
          leg.size,
          woodDark,
          true,
        ),
        matrix,
      );
    }
    timber(
      batches.timber,
      { x: leg.size, y: leg.size, z: footZ * 2 },
      {
        x,
        y: bench.seatHeight - bench.thickness - leg.size * HALF,
        z: 0,
      },
      woodDark,
      matrix,
    );
  }
}

/** Soil, a few tufts of grass and red and white blooms in a planter (in its own frame, then placed). */
function plantPlanter(batches: GardenBatches, planter: GardenPlanter, seed: number): void {
  const {
    soil,
    reachInset,
    tufts,
    tuftScale,
    blooms,
    bloomColors,
    bloomRadius,
    bloomHeightShare,
    bloomLift,
    bloomShade,
  } = PLANTER_PLANTING;
  const size = planterSize(planter);
  const matrix = instanceMatrix({ x: planter.x, y: 0, z: planter.z }, planter.yawDeg);
  const random = mulberry32(seed);
  const soilY = size.height * soil.heightShare;
  batches.flat.add(
    block({
      size: { x: size.width - soil.inset * 2, y: soil.thickness, z: size.depth - soil.inset * 2 },
      at: { x: 0, y: soilY, z: 0 },
      surface: null,
      color: soil.color,
      omit: ["ny"],
    }),
    matrix,
  );
  const reach = { x: size.width * HALF - reachInset, z: size.depth * HALF - reachInset };
  for (let i = 0; i < tufts; i += 1) {
    addGrassTuft(
      batches,
      random,
      {
        x: between(random, -reach.x, reach.x),
        y: soilY,
        z: between(random, -reach.z, reach.z),
      },
      matrix,
      tuftScale,
    );
  }
  for (let i = 0; i < blooms; i += 1) {
    const color = bloomColors[i % bloomColors.length] ?? GARDEN_FALLBACK_COLORS.bloom;
    const at = {
      x: between(random, -reach.x, reach.x),
      y: soilY + between(random, bloomLift.min, bloomLift.max),
      z: between(random, -reach.z, reach.z),
    };
    batches.petals.add(
      ball(
        new Vector3(at.x, at.y, at.z),
        bloomRadius,
        bloomRadius * bloomHeightShare,
        color,
        bloomShade,
      ),
      matrix,
    );
  }
}

/** The planter boxes: the Poly Haven models when loaded, else plain timber boxes of the same size; planted either way. */
export function addPlanters(batches: GardenBatches, models?: ModelSet): void {
  GARDEN_PLANTERS.forEach((planter, index) => {
    const id = GARDEN_MODELS.planters[planter.model];
    const matrix = instanceMatrix({ x: planter.x, y: 0, z: planter.z }, planter.yawDeg);
    if (atlasModelReady(models, id) && models) {
      addAtlasModel(batches.atlas, models, id, matrix);
    } else {
      const size = modelSize(id);
      timber(
        batches.timber,
        { x: size.width, y: size.height, z: size.depth },
        {
          x: 0,
          y: size.height * HALF,
          z: 0,
        },
        PLANTER_PLANTING.standInColor,
        matrix,
      );
    }
    plantPlanter(batches, planter, PLANTER_PLANTING.seed + index);
  });
}

/** The wall of the tool corner: upright planks between three posts, a cap board over them and pegs. */
function addToolWall(batches: GardenBatches): void {
  const { wall } = TOOL_CORNER;
  const planks = Math.round(wall.width / wall.plankWidth);
  const pitch = wall.width / planks;
  for (let i = 0; i < planks; i += 1) {
    timber(
      batches.timber,
      { x: pitch - wall.plankGap, y: wall.height, z: wall.thickness },
      {
        x: wall.center.x - wall.width * HALF + (i + HALF) * pitch,
        y: wall.height * HALF,
        z: wall.center.z,
      },
      wall.colors[i % wall.colors.length] ?? GARDEN_FALLBACK_COLORS.timber,
    );
  }
  for (const along of [-1, 0, 1]) {
    timber(
      batches.timber,
      { x: wall.postSize, y: wall.height + wall.cap.height, z: wall.postSize },
      {
        x: wall.center.x + along * (wall.width * HALF - wall.postSize * HALF),
        y: (wall.height + wall.cap.height) * HALF,
        z: wall.center.z + wall.thickness * HALF + wall.postSize * HALF - wall.postSetback,
      },
      wall.cap.color,
    );
  }
  timber(
    batches.timber,
    {
      x: wall.width + wall.cap.overhang * 2,
      y: wall.cap.height,
      z: wall.thickness + wall.cap.overhang * 2,
    },
    { x: wall.center.x, y: wall.height + wall.cap.height * HALF, z: wall.center.z },
    wall.cap.color,
  );
  for (const x of [TOOL_CORNER.items.hose.x, TOOL_CORNER.items.trowel.x]) {
    for (const y of wall.peg.heights) {
      timber(
        batches.timber,
        { x: wall.peg.size, y: wall.peg.size, z: wall.peg.out },
        {
          x: x - wall.peg.offsetX,
          y,
          z: wall.center.z + wall.thickness * HALF + wall.peg.out * HALF,
        },
        wall.cap.color,
      );
    }
  }
}

/** The workbench in front of the wall: a thick top on four legs and a shelf under it. */
function addWorkbench(batches: GardenBatches): void {
  const {
    at,
    width,
    depth,
    height,
    topThickness,
    leg,
    shelfHeight,
    shelfThickness,
    wood,
    woodDark,
  } = TOOL_CORNER.workbench;
  timber(
    batches.timber,
    { x: width, y: topThickness, z: depth },
    {
      x: at.x,
      y: height - topThickness * HALF,
      z: at.z,
    },
    wood,
  );
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      timber(
        batches.timber,
        { x: leg, y: height - topThickness, z: leg },
        {
          x: at.x + sx * (width * HALF - leg),
          y: (height - topThickness) * HALF,
          z: at.z + sz * (depth * HALF - leg),
        },
        woodDark,
      );
    }
  }
  timber(
    batches.timber,
    { x: width - leg * 2, y: shelfThickness, z: depth - leg * 2 },
    {
      x: at.x,
      y: shelfHeight,
      z: at.z,
    },
    woodDark,
  );
}

/** The matrix of a tool leaned back against the wall: its foot at (x, z), its top towards the wall (-z). */
function leaningMatrix(x: number, footZ: number, leanDeg: number, yawDeg: number) {
  return placementMatrix({
    position: { x, y: 0, z: footZ },
    rotation: { x: -degToRad(leanDeg), y: degToRad(yawDeg), z: 0 },
  });
}

/**
 * The tool corner: the wall, the workbench and, from Poly Haven's `the_shed` models, the spade and
 * the pickaxe leaning on the wall, the hose on a peg, the watering can and the trowel on the
 * bench and a bucket on the ground. The wall and the bench are drawn without the models too.
 */
export function addToolCorner(batches: GardenBatches, models?: ModelSet): void {
  addToolWall(batches);
  addWorkbench(batches);
  const { wall, workbench, items } = TOOL_CORNER;
  const front = wall.center.z + wall.thickness * HALF;
  const benchTop = workbench.height;
  const place3 = (id: string, matrix: ReturnType<typeof instanceMatrix>) => {
    if (atlasModelReady(models, id) && models) addAtlasModel(batches.atlas, models, id, matrix);
  };
  for (const [id, tool] of [
    [GARDEN_MODELS.tools.spade, items.spade],
    [GARDEN_MODELS.tools.pickaxe, items.pickaxe],
  ] as const) {
    const height = atlasModelReady(models, id) && models ? models.boundsOf(id).max.y : 0;
    const footZ = front + Math.sin(degToRad(tool.leanDeg)) * height + TOOL_CORNER.footGap;
    place3(id, leaningMatrix(tool.x, footZ, tool.leanDeg, tool.yawDeg));
  }
  const hoseDepth = modelSize(GARDEN_MODELS.tools.hose).depth;
  place3(
    GARDEN_MODELS.tools.hose,
    instanceMatrix({ x: items.hose.x, y: items.hose.y, z: front + hoseDepth * HALF }, 0),
  );
  place3(
    GARDEN_MODELS.tools.wateringCan,
    instanceMatrix(
      { x: items.wateringCan.x, y: benchTop, z: workbench.at.z },
      items.wateringCan.yawDeg,
    ),
  );
  place3(
    GARDEN_MODELS.tools.trowel,
    instanceMatrix({ x: items.trowel.x, y: benchTop, z: workbench.at.z }, items.trowel.yawDeg),
  );
  if (atlasModelReady(models, GARDEN_MODELS.bucket) && models) {
    addAtlasModel(
      batches.atlas,
      models,
      GARDEN_MODELS.bucket,
      instanceMatrix({ x: items.bucket.x, y: 0, z: items.bucket.z }, 0),
    );
  } else {
    const pail = TOOL_CORNER.bucketStandIn;
    batches.timber.add(
      styled(
        place(cylinderGeometry(pail.radiusTop, pail.radiusBottom, pail.height, pail.sides), {
          position: { x: items.bucket.x, y: 0, z: items.bucket.z },
        }),
        "timber",
        pail.color,
      ),
    );
  }
}
