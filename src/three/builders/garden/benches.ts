import { Matrix4 } from "three";

import { benchModelStretchX } from "@/config/benchModel";
import { GARDEN_BENCHES } from "@/config/garden";
import { DISTRICT_MODELS } from "@/config/models";

import { instanceMatrix } from "@/three/geometry/instantiate";
import type { ModelSet } from "@/three/models/modelSet";

import { addAtlasModel, atlasModelReady } from "../atlasModels";
import { benchParts } from "../createClutter";
import type { GardenBatches } from "./batches";

/**
 * The garden's benches (round the fire pit too), turned to face where each is set: the painted
 * Poly Haven bench (`garden-bench`, stretched along its length to the footprint of the square's
 * bench, `benchModelStretchX`) when it is loaded, else the square's bench (`benchParts`). Both
 * have their seat at the same height, so a character sits on either (the benches are seats).
 */
export function addBenches(batches: GardenBatches, models?: ModelSet): void {
  const id = DISTRICT_MODELS.garden.bench;
  const modelled = atlasModelReady(models, id);
  const stretch = new Matrix4().makeScale(benchModelStretchX(id), 1, 1);
  for (const bench of GARDEN_BENCHES) {
    const matrix = instanceMatrix({ x: bench.x, y: 0, z: bench.z }, bench.yawDeg);
    if (modelled && models) {
      addAtlasModel(batches.atlas, models, id, matrix.multiply(stretch));
    } else {
      for (const part of benchParts()) batches.timber.add(part, matrix);
    }
  }
}
