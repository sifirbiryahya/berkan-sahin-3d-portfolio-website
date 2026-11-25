import { Vector3, type Matrix4 } from "three";

import {
  CONIFER_MODELS,
  GARDEN_CONIFERS,
  GARDEN_GRASS,
  GARDEN_TOPIARY,
  GRASS_TUFT,
  TOPIARY_SHAPES,
  type Topiary,
} from "@/config/garden";

import { instanceMatrix } from "@/three/geometry/instantiate";
import { between, mulberry32, type Random } from "@/three/geometry/rng";
import { coneGeometry, cylinderGeometry, icosphereGeometry, place } from "@/three/geometry/shapes";
import type { ModelSet } from "@/three/models/modelSet";
import { TRUNK_PART } from "@/three/models/modelParts";
import { MODEL_BODY_PART } from "@/config/models";

import { cone, orient, ramp } from "../flowers/parts";
import { styled } from "../parts/style";
import type { GardenBatches } from "./batches";

const HALF = 1 / 2;
/** Does the grass of a patch thin with the tier? Tufts of a non-essential patch are left out on the low tier. */
const FULL_FOLIAGE = 1;
/** A blade's colour is its tuft's, brightened or darkened by a factor in this range. */
const BLADE_SHADE = { min: 0.88, max: 1.1 } as const;
/** A conifer without its model is a trunk and three cones (sized for scale 1, about the model's 6 m): their size and colour. */
const STAND_IN_CONIFER = {
  trunk: { radius: 0.12, height: 0.9, sides: 6, color: "#4a3222" },
  tiers: [
    { radius: 1.1, height: 2.2, at: 0.7 },
    { radius: 0.85, height: 2, at: 2 },
    { radius: 0.55, height: 1.8, at: 3.4 },
  ],
  sides: 8,
  color: "#2f5a3a",
} as const;

/**
 * A tuft of ornamental grass at `at` (in the frame of `matrix` when given): blades as thin
 * three-sided cones fanning out, tan, gold and green, a little different each. `heightScale` shrinks
 * the tuft (the grass in a planter). They are drawn with the two-sided leaf material.
 */
export function addGrassTuft(
  batches: GardenBatches,
  random: Random,
  at: { x: number; y: number; z: number },
  matrix?: Matrix4,
  heightScale = 1,
): void {
  const { blades, height, bladeRadius, sides, lean, footSpread, colors } = GRASS_TUFT;
  const base = colors[Math.floor(random() * colors.length)] ?? colors[0];
  const start = random() * Math.PI * 2;
  for (let i = 0; i < blades; i += 1) {
    const tall = between(random, height.min, height.max) * heightScale;
    const angle = start + (i / blades) * Math.PI * 2 + (random() - HALF) * GRASS_TUFT.angleJitter;
    const shade = between(random, BLADE_SHADE.min, BLADE_SHADE.max);
    const blade = cone(bladeRadius, tall, sides, base ?? "#b8a35a", ramp(GRASS_TUFT.ramp, tall));
    blade.scale(shade, 1, shade);
    const foot = new Vector3(
      at.x + Math.cos(angle) * footSpread * random(),
      at.y,
      at.z + Math.sin(angle) * footSpread * random(),
    );
    batches.leaves.add(orient(blade, foot, angle, between(random, lean.min, lean.max)), matrix);
  }
}

/** The patches of ornamental grass; the low tier keeps the essential patches. */
export function addGrass(batches: GardenBatches, foliageScale: number): void {
  const random = mulberry32(GRASS_TUFT.seed);
  for (const patch of GARDEN_GRASS) {
    for (let i = 0; i < patch.tufts; i += 1) {
      // The random numbers are drawn for every tuft, so a patch left out does not move the others.
      const at = {
        x: between(random, patch.box.minX, patch.box.maxX),
        y: 0,
        z: between(random, patch.box.minZ, patch.box.maxZ),
      };
      if (patch.essential || foliageScale >= FULL_FOLIAGE) addGrassTuft(batches, random, at);
    }
  }
}

/** One clipped boxwood: a ball, a cone or three tiers on a short trunk, a little different in shade each. */
function addTopiary(batches: GardenBatches, bush: Topiary, index: number): void {
  const { ball, cone: coneShape, tiers, trunk, colors } = TOPIARY_SHAPES;
  const color = colors[index % colors.length] ?? colors[0] ?? "#2f5a30";
  const matrix = instanceMatrix({ x: bush.x, y: 0, z: bush.z }, 0, bush.scale);
  const stem = (height: number) =>
    styled(
      place(cylinderGeometry(trunk.radius, trunk.radius, height, trunk.sides), {
        position: { x: 0, y: 0, z: 0 },
      }),
      null,
      trunk.color,
    );
  if (bush.shape === "ball") {
    batches.flat.add(stem(ball.trunkHeight + ball.radius), matrix);
    batches.canopy.add(
      styled(
        place(icosphereGeometry(ball.radius, ball.detail), {
          position: { x: 0, y: ball.trunkHeight + ball.radius, z: 0 },
        }),
        null,
        color,
      ),
      matrix,
    );
  } else if (bush.shape === "cone") {
    batches.flat.add(stem(coneShape.trunkHeight * 2), matrix);
    batches.canopy.add(
      styled(
        place(coneGeometry(coneShape.radius, coneShape.height, coneShape.sides), {
          position: { x: 0, y: coneShape.trunkHeight, z: 0 },
        }),
        null,
        color,
      ),
      matrix,
    );
  } else {
    batches.flat.add(stem(tiers.trunkHeight * 2), matrix);
    tiers.radii.forEach((radius, level) => {
      batches.canopy.add(
        styled(
          place(coneGeometry(radius, tiers.tierHeight * tiers.coneShare, tiers.sides), {
            position: { x: 0, y: tiers.trunkHeight + level * tiers.tierHeight, z: 0 },
          }),
          null,
          color,
        ),
        matrix,
      );
    });
  }
}

/** The clipped boxwood in pairs. */
export function addTopiaries(batches: GardenBatches): void {
  GARDEN_TOPIARY.forEach((bush, index) => addTopiary(batches, bush, index));
}

/** A conifer where its model did not load: a trunk and three stacked cones. */
function addStandInConifer(batches: GardenBatches, matrix: Matrix4): void {
  const { trunk, tiers, sides, color } = STAND_IN_CONIFER;
  batches.flat.add(
    styled(
      cylinderGeometry(trunk.radius, trunk.radius, trunk.height, trunk.sides),
      null,
      trunk.color,
    ),
    matrix,
  );
  for (const tier of tiers) {
    batches.canopy.add(
      styled(
        place(coneGeometry(tier.radius, tier.height, sides), {
          position: { x: 0, y: tier.at, z: 0 },
        }),
        null,
        color,
      ),
      matrix,
    );
  }
}

/**
 * The conifers: the baked Nature Kit pines and cypresses (the trunk on the flat batch, the crown on
 * the canopy), else stacked cones. Built on every tier (each one blocks the grid).
 */
export function addConifers(batches: GardenBatches, models?: ModelSet): void {
  for (const tree of GARDEN_CONIFERS) {
    const id = CONIFER_MODELS[tree.kind];
    const matrix = instanceMatrix({ x: tree.x, y: 0, z: tree.z }, tree.yawDeg, tree.scale);
    if (models?.has(id)) {
      batches.flat.add(models.geometryOf(id, TRUNK_PART), matrix);
      batches.canopy.add(models.geometryOf(id, MODEL_BODY_PART), matrix);
    } else {
      addStandInConifer(batches, instanceMatrix({ x: tree.x, y: 0, z: tree.z }, 0, tree.scale));
    }
  }
}
