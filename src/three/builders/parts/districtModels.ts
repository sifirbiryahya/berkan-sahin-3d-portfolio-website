import { Color, type Matrix4 } from "three";

import { BUILDER_COLORS } from "@/config/builders";
import { DISTRICT_MODELS, MODEL_BODY_PART, MODEL_GLASS_PART } from "@/config/models";

import { paint } from "@/three/geometry/attributes";
import type { MeshBatch } from "@/three/geometry/batch";
import type { ModelSet } from "@/three/models/modelSet";

import { benchParts } from "../createClutter";

/** The batches a district bench goes into: timber for the procedural bench, flat for the model. */
export interface BenchBatches {
  timber: MeshBatch;
  flat: MeshBatch;
}

/** The batches a lantern model goes into: the post and cap on flat, the lamp on the glowing glass. */
export interface LanternBatches {
  flat: MeshBatch;
  glass: MeshBatch;
}

/** A model placed in a batch (the geometry is a copy; the batch owns it). */
export function addModel(
  batch: MeshBatch,
  models: ModelSet,
  id: string,
  matrix: Matrix4,
  part?: string,
): void {
  batch.add(models.geometryOf(id, part), matrix);
}

/** A bench at `matrix`: the baked bench when the model set has it, else the square's procedural bench. */
export function addBench(
  batches: BenchBatches,
  models: ModelSet | undefined,
  matrix: Matrix4,
): void {
  if (models?.has(DISTRICT_MODELS.bench)) {
    addModel(batches.flat, models, DISTRICT_MODELS.bench, matrix);
    return;
  }
  for (const part of benchParts()) batches.timber.add(part, matrix);
}

const glow = new Color(BUILDER_COLORS.glow);

/**
 * A lamp post from the baked lantern model at `matrix`: its lamp (the "glass" part) is painted the
 * warm glow of the other lamps and goes to the glass batch, the rest to the flat one. Returns false
 * when the model is missing (the caller draws its own lamp).
 */
export function addLanternModel(
  batches: LanternBatches,
  models: ModelSet | undefined,
  matrix: Matrix4,
): boolean {
  if (!models?.has(DISTRICT_MODELS.lantern)) return false;
  addModel(batches.flat, models, DISTRICT_MODELS.lantern, matrix, MODEL_BODY_PART);
  batches.glass.add(
    paint(models.geometryOf(DISTRICT_MODELS.lantern, MODEL_GLASS_PART), glow),
    matrix,
  );
  return true;
}
