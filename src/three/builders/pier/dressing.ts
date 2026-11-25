import { BUILDER_COLORS } from "@/config/builders";
import {
  PIER_BENCHES,
  PIER_BOLLARDS,
  PIER_CARGO,
  PIER_CARGO_FALLBACK,
  PIER_CARGO_SOLID_M,
  PIER_LAMP,
  PIER_LAMPS,
  PIER_LIFEBUOY,
  PIER_TOP_Y,
} from "@/config/pier";

import { prepare } from "@/three/geometry/attributes";
import { instanceMatrix } from "@/three/geometry/instantiate";
import { coneGeometry, cylinderGeometry, place } from "@/three/geometry/shapes";

import { DISTRICT_MODELS } from "@/config/models";
import type { ModelSet } from "@/three/models/modelSet";

import { isBuilt } from "../park/decor";
import { addBench, addLanternModel, addModel } from "../parts/districtModels";
import { block, styled } from "../parts/style";
import type { PierBatches } from "./batches";

const HALF = 1 / 2;
const FULL_TURN = Math.PI * 2;
const QUARTER_TURN = Math.PI / 2;

/** The lamp posts: a pole, a glowing head and a cap each (the low tier keeps only the essential ones). */
export function addLamps(batches: PierBatches, foliageScale: number, models?: ModelSet): void {
  const { poleRadius, poleHeight, poleSegments, head, cap, poleColor } = PIER_LAMP;
  for (const lamp of PIER_LAMPS) {
    if (!isBuilt(lamp.essential, foliageScale)) continue;
    const modelMatrix = instanceMatrix(
      { x: lamp.x, y: PIER_TOP_Y, z: lamp.z },
      0,
      PIER_LAMP.modelScale,
    );
    if (addLanternModel(batches, models, modelMatrix)) continue;
    const pole = cylinderGeometry(poleRadius, poleRadius, poleHeight, poleSegments);
    place(pole, { position: { x: lamp.x, y: PIER_TOP_Y, z: lamp.z } });
    batches.timber.add(styled(prepare(pole), "timber", poleColor));
    batches.glass.add(
      block({
        size: { x: head.size, y: head.height, z: head.size },
        at: { x: lamp.x, y: PIER_TOP_Y + poleHeight + head.height * HALF, z: lamp.z },
        surface: null,
        // The same warm glow as the square's lanterns.
        color: BUILDER_COLORS.glow,
        omit: ["ny"],
      }),
    );
    const roof = coneGeometry(cap.radius, cap.height, cap.segments);
    place(roof, { position: { x: lamp.x, y: PIER_TOP_Y + poleHeight + head.height, z: lamp.z } });
    batches.flat.add(styled(prepare(roof), null, poleColor));
  }
}

/** The benches: the square's bench, set against the north rail facing south (always built: they are sat on). */
export function addBenches(batches: PierBatches, models?: ModelSet): void {
  for (const bench of PIER_BENCHES) {
    addBench(
      batches,
      models,
      instanceMatrix({ x: bench.x, y: PIER_TOP_Y, z: bench.z }, bench.yawDeg),
    );
  }
}

/**
 * Barrels, crates and a chest on the deck (the Pirate Kit models). Each one that has no model is a plain
 * stand-in of its solid footprint (`PIER_CARGO_FALLBACK`): a barrel a cylinder, the others a box.
 */
export function addCargo(batches: PierBatches, models?: ModelSet): void {
  const ids = DISTRICT_MODELS.pier;
  const modelOf = { barrel: ids.barrel, crate: ids.crate, chest: ids.chest } as const;
  for (const item of PIER_CARGO) {
    const id = modelOf[item.kind];
    if (models?.has(id)) {
      const matrix = instanceMatrix(
        { x: item.x, y: PIER_TOP_Y, z: item.z },
        item.yawDeg,
        item.scale,
      );
      addModel(batches.flat, models, id, matrix);
      continue;
    }
    const stand = PIER_CARGO_FALLBACK[item.kind];
    const radius = PIER_CARGO_SOLID_M[item.kind];
    if (item.kind === "barrel") {
      const drum = cylinderGeometry(radius, radius, stand.heightM, PIER_CARGO_FALLBACK.segments);
      place(drum, { position: { x: item.x, y: PIER_TOP_Y, z: item.z } });
      batches.timber.add(styled(prepare(drum), "timber", stand.color));
      continue;
    }
    batches.flat.add(
      block({
        size: { x: radius * 2, y: stand.heightM, z: radius * 2 },
        at: { x: item.x, y: PIER_TOP_Y + stand.heightM * HALF, z: item.z },
        surface: null,
        color: stand.color,
        omit: ["ny"],
      }),
    );
  }
}

/** The mooring bollards on the head's south edge (always built: the boat is moored between them). */
export function addBollards(batches: PierBatches): void {
  const { xs, z, radius, height, segments, color } = PIER_BOLLARDS;
  for (const x of xs) {
    const post = cylinderGeometry(radius, radius, height, segments);
    place(post, { position: { x, y: PIER_TOP_Y, z } });
    batches.timber.add(styled(prepare(post), "timber", color));
  }
}

/** The lifebuoy: a ring of short bars, red and white, standing in the plane of the rail it hangs on. */
export function addLifebuoy(batches: PierBatches, foliageScale: number): void {
  const { x, z, centerHeight, radius, bars, barSize, barOverlap, colors, essential } =
    PIER_LIFEBUOY;
  if (!isBuilt(essential, foliageScale)) return;
  const length = ((FULL_TURN * radius) / bars) * barOverlap;
  for (let i = 0; i < bars; i += 1) {
    const angle = (i / bars) * FULL_TURN;
    batches.flat.add(
      block({
        size: { x: length, y: barSize, z: barSize },
        at: {
          x: x + Math.cos(angle) * radius,
          y: PIER_TOP_Y + centerHeight + Math.sin(angle) * radius,
          z,
        },
        surface: null,
        color: colors[i % colors.length] ?? colors[0],
        rotationZ: angle + QUARTER_TURN,
      }),
    );
  }
}
