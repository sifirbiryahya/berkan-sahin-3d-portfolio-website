import type { Matrix4 } from "three";

import {
  PARK_BENCHES,
  PARK_BIN,
  PARK_BINS,
  PARK_FOUNTAIN,
  PARK_LAMP,
  PARK_LAMPS,
  PARK_TREE,
  PARK_TREES,
  type ParkTree,
} from "@/config/park";

import { prepare } from "@/three/geometry/attributes";
import { instanceMatrix } from "@/three/geometry/instantiate";
import { cylinderGeometry, coneGeometry, icosphereGeometry, place } from "@/three/geometry/shapes";

import { benchParts } from "../createClutter";
import { block, styled } from "../parts/style";
import type { ParkBatches } from "./batches";

/** The benches: the square's bench (`benchParts`), turned to face the play area it looks at. */
export function addBenches(batches: ParkBatches): void {
  for (const bench of PARK_BENCHES) {
    const matrix = instanceMatrix({ x: bench.x, y: 0, z: bench.z }, bench.yawDeg);
    for (const part of benchParts()) batches.timber.add(part, matrix);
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
  batches.flat.add(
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

/** The lamp posts, the bins and the drinking fountain; the low tier keeps the essential ones. */
export function addFurniture(batches: ParkBatches, foliageScale: number): void {
  for (const lamp of PARK_LAMPS) {
    if (isBuilt(lamp.essential, foliageScale)) {
      addLamp(batches, instanceMatrix({ x: lamp.x, y: 0, z: lamp.z }));
    }
  }
  for (const bin of PARK_BINS) {
    if (isBuilt(bin.essential, foliageScale)) {
      addBin(batches, instanceMatrix({ x: bin.x, y: 0, z: bin.z }));
    }
  }
  addFountain(batches);
}
