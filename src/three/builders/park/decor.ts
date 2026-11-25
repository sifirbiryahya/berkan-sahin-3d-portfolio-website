import { Matrix4 } from "three";

import { benchModelStretchX } from "@/config/benchModel";
import { DISTRICT_MODELS } from "@/config/models";
import {
  PARK_BENCHES,
  PARK_BIN,
  PARK_BINS,
  PARK_CRATES,
  PARK_FOUNTAIN,
  PARK_LAMP,
  PARK_LAMPS,
  PARK_TREE,
  PARK_TREES,
  PARK_UTILITY_BOX,
  type ParkTree,
} from "@/config/park";
import { modelSize } from "@/config/roomModels";

import { prepare } from "@/three/geometry/attributes";
import { instanceMatrix } from "@/three/geometry/instantiate";
import { cylinderGeometry, coneGeometry, icosphereGeometry, place } from "@/three/geometry/shapes";
import type { ModelSet } from "@/three/models/modelSet";

import { addAtlasModel, atlasModelReady } from "../atlasModels";
import { benchParts } from "../createClutter";
import { block, styled } from "../parts/style";
import type { ParkBatches } from "./batches";

const PARK_MODELS = DISTRICT_MODELS.park;
/** The painted timber of a crate or cabinet that stands in for a model that did not load. */
const STAND_IN = { crate: "#8a5a34", cabinet: "#5f6770" } as const;

/**
 * The benches, turned to face the play area each looks at: the Poly Haven bench (`park-bench`,
 * stretched along its length to the footprint of the square's bench, `benchModelStretchX`) when it
 * is loaded, else the square's bench (`benchParts`). Both have their seat at the same height.
 */
export function addBenches(batches: ParkBatches, models?: ModelSet): void {
  const modelled = atlasModelReady(models, PARK_MODELS.bench);
  const stretch = new Matrix4().makeScale(benchModelStretchX(PARK_MODELS.bench), 1, 1);
  for (const bench of PARK_BENCHES) {
    const matrix = instanceMatrix({ x: bench.x, y: 0, z: bench.z }, bench.yawDeg);
    if (modelled && models) {
      addAtlasModel(batches.atlas, models, PARK_MODELS.bench, matrix.multiply(stretch));
    } else {
      for (const part of benchParts()) batches.timber.add(part, matrix);
    }
  }
}

/** Does an item with this `essential` flag get built at this foliage scale (1: all of them)? */
export function isBuilt(essential: boolean, foliageScale: number): boolean {
  return essential || foliageScale >= 1;
}

function addTree(batches: ParkBatches, tree: ParkTree): void {
  const { trunk, crown, detail } = PARK_TREE;
  const matrix = instanceMatrix({ x: tree.x, y: 0, z: tree.z }, 0, tree.scale);
  batches.timber.add(
    styled(
      prepare(cylinderGeometry(trunk.radiusTop, trunk.radiusBottom, trunk.height, trunk.segments)),
      "timber",
      trunk.color,
    ),
    matrix,
  );
  for (const lump of crown) {
    batches.canopy.add(
      styled(
        place(icosphereGeometry(lump.radius, detail), {
          position: { x: lump.dx, y: lump.y, z: lump.dz },
        }),
        null,
        lump.color,
      ),
      matrix,
    );
  }
}

/** The shade trees; the low tier keeps only the essential ones. */
export function addTrees(batches: ParkBatches, foliageScale: number): void {
  for (const tree of PARK_TREES) {
    if (isBuilt(tree.essential, foliageScale)) addTree(batches, tree);
  }
}

function addLamp(batches: ParkBatches, matrix: Matrix4): void {
  const { base, post, head, cap } = PARK_LAMP;
  batches.flat.add(
    block({
      size: { x: base.size, y: base.height, z: base.size },
      at: { x: 0, y: base.height / 2, z: 0 },
      surface: null,
      color: base.color,
      omit: ["ny"],
    }),
    matrix,
  );
  // The post is dark painted steel, drawn with the shiny metal: a thin square tube under the head.
  batches.metal.add(
    block({
      size: { x: post.size, y: post.height, z: post.size },
      at: { x: 0, y: base.height + post.height / 2, z: 0 },
      surface: null,
      color: post.color,
    }),
    matrix,
  );
  const headY = base.height + post.height;
  batches.flat.add(
    block({
      size: { x: head.size, y: head.height, z: head.size },
      at: { x: 0, y: headY + head.height / 2, z: 0 },
      surface: null,
      color: head.color,
    }),
    matrix,
  );
  batches.flat.add(
    styled(
      place(coneGeometry(cap.radius, cap.height, cap.segments), {
        position: { x: 0, y: headY + head.height, z: 0 },
      }),
      null,
      cap.color,
    ),
    matrix,
  );
}

/** A bin where the drum model did not load: a painted bin with a lid. */
function addBin(batches: ParkBatches, matrix: Matrix4): void {
  const { lid } = PARK_BIN;
  batches.flat.add(
    styled(
      prepare(
        cylinderGeometry(
          PARK_BIN.radiusTop,
          PARK_BIN.radiusBottom,
          PARK_BIN.height,
          PARK_BIN.segments,
        ),
      ),
      null,
      PARK_BIN.color,
    ),
    matrix,
  );
  batches.flat.add(
    styled(
      place(
        cylinderGeometry(
          PARK_BIN.radiusTop + lid.grow,
          PARK_BIN.radiusTop + lid.grow,
          lid.height,
          PARK_BIN.segments,
        ),
        { position: { x: 0, y: PARK_BIN.height, z: 0 } },
      ),
      null,
      lid.color,
    ),
    matrix,
  );
}

/** A drinking fountain: a stone pedestal, a shallow basin on top of it and a spout. */
function addFountain(batches: ParkBatches): void {
  const { at, pedestal, basin, spout } = PARK_FOUNTAIN;
  const matrix = instanceMatrix({ x: at.x, y: 0, z: at.z });
  batches.flat.add(
    block({
      size: { x: pedestal.size, y: pedestal.height, z: pedestal.size },
      at: { x: 0, y: pedestal.height / 2, z: 0 },
      surface: null,
      color: pedestal.color,
      omit: ["ny"],
    }),
    matrix,
  );
  batches.flat.add(
    block({
      size: { x: basin.size, y: basin.height, z: basin.size },
      at: { x: 0, y: pedestal.height + basin.height / 2, z: 0 },
      surface: null,
      color: basin.color,
    }),
    matrix,
  );
  batches.flat.add(
    styled(
      place(cylinderGeometry(spout.radius, spout.radius, spout.height, PARK_BIN.segments), {
        position: { x: 0, y: pedestal.height + basin.height, z: 0 },
      }),
      null,
      spout.color,
    ),
    matrix,
  );
}

/** A crate or the cabinet that stands in for a model that did not load: a plain box of the model's size. */
function addStandIn(batches: ParkBatches, modelId: string, matrix: Matrix4, color: string): void {
  const size = modelSize(modelId);
  batches.timber.add(
    block({
      size: { x: size.width, y: size.height, z: size.depth },
      at: { x: 0, y: size.height / 2, z: 0 },
      surface: "timber",
      color,
      omit: ["ny"],
    }),
    matrix,
  );
}

/**
 * The lamp posts, the bins, the crates, the utility cabinet and the drinking fountain; the low tier
 * keeps the essential ones (the lamps at the gate and the bins are not all essential; the crates and
 * the cabinet are always drawn, they are few and blocked on the grid). The bins are navy drums, the crates and the cabinet Poly Haven models; a model that did not load is
 * replaced by a painted bin or a plain box of its size.
 */
export function addFurniture(batches: ParkBatches, foliageScale: number, models?: ModelSet): void {
  for (const lamp of PARK_LAMPS) {
    if (isBuilt(lamp.essential, foliageScale)) {
      addLamp(batches, instanceMatrix({ x: lamp.x, y: 0, z: lamp.z }));
    }
  }
  const drum = atlasModelReady(models, PARK_MODELS.drum);
  for (const bin of PARK_BINS) {
    if (!isBuilt(bin.essential, foliageScale)) continue;
    const matrix = instanceMatrix({ x: bin.x, y: 0, z: bin.z });
    if (drum && models) addAtlasModel(batches.atlas, models, PARK_MODELS.drum, matrix);
    else addBin(batches, matrix);
  }
  for (const crate of PARK_CRATES) {
    const id = PARK_MODELS.crates[crate.model];
    const matrix = instanceMatrix({ x: crate.x, y: 0, z: crate.z }, crate.yawDeg);
    if (atlasModelReady(models, id) && models) addAtlasModel(batches.atlas, models, id, matrix);
    else addStandIn(batches, id, matrix, STAND_IN.crate);
  }
  const cabinet = PARK_MODELS.utilityBox;
  const cabinetMatrix = instanceMatrix(
    { x: PARK_UTILITY_BOX.x, y: 0, z: PARK_UTILITY_BOX.z },
    PARK_UTILITY_BOX.yawDeg,
  );
  if (atlasModelReady(models, cabinet) && models) {
    addAtlasModel(batches.atlas, models, cabinet, cabinetMatrix);
  } else {
    addStandIn(batches, cabinet, cabinetMatrix, STAND_IN.cabinet);
  }
  addFountain(batches);
}
