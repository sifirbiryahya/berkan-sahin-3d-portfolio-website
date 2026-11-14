import { GARDEN_PERGOLA, pergolaPostSpots } from "@/config/garden";

import { between, mulberry32 } from "@/three/geometry/rng";
import { place } from "@/three/geometry/shapes";

import { column, cone, ramp } from "../flowers/parts";
import { block } from "../parts/style";
import type { GardenBatches } from "./batches";

const HALF = 0.5;

/**
 * The pergola in the north east: timber posts, two beams, cross rafters, a vine round every post
 * and clusters of wisteria hanging from the roof.
 */
export function addPergola(batches: GardenBatches): void {
  const { center, length, depth, postSize, postHeight, beam, rafter, wood, woodDark, vine } =
    GARDEN_PERGOLA;
  for (const spot of pergolaPostSpots()) {
    batches.timber.add(
      block({
        size: { x: postSize, y: postHeight, z: postSize },
        at: { x: spot.x, y: postHeight / 2, z: spot.z },
        surface: "timber",
        color: woodDark,
        omit: ["ny"],
      }),
    );
    batches.leaves.add(
      column(
        vine.radius,
        vine.radius * HALF,
        postHeight * vine.heightShare,
        vine.sides,
        vine.color,
      ).translate(spot.x, 0, spot.z),
    );
  }
  for (const side of [-1, 1]) {
    batches.timber.add(
      block({
        size: { x: length, y: beam.height, z: beam.thickness },
        at: {
          x: center.x,
          y: postHeight + beam.height / 2,
          z: center.z + side * (depth / 2 - postSize / 2),
        },
        surface: "timber",
        color: wood,
      }),
    );
  }
  const rafterY = postHeight + beam.height + rafter.height / 2;
  for (let i = 0; i < rafter.count; i += 1) {
    batches.timber.add(
      block({
        size: { x: rafter.width, y: rafter.height, z: depth + rafter.overhang * 2 },
        at: {
          x: center.x + (i / (rafter.count - 1) - HALF) * (length - rafter.width),
          y: rafterY,
          z: center.z,
        },
        surface: "timber",
        color: wood,
      }),
    );
  }
  addWisteria(batches);
}

/** Wisteria: clusters of purple flowers (cones, point down) hanging from under the rafters. */
function addWisteria(batches: GardenBatches): void {
  const { center, length, depth, postHeight, beam, wisteria } = GARDEN_PERGOLA;
  const random = mulberry32(wisteria.seed);
  const top = postHeight + beam.height;
  for (let i = 0; i < wisteria.clusters; i += 1) {
    const x = center.x + between(random, -1, 1) * (length / 2 - wisteria.inset);
    const z = center.z + between(random, -1, 1) * (depth / 2 - wisteria.inset);
    const color = wisteria.colors[i % wisteria.colors.length];
    if (color === undefined) throw new Error("GARDEN_PERGOLA.wisteria has no colours");
    const long = between(random, wisteria.length.min, wisteria.length.max);
    const short = long * wisteria.side.length;
    const hang = (reach: number, radius: number, dx: number) =>
      place(cone(radius, reach, wisteria.sides, color, ramp(wisteria.shade, reach)), {
        rotation: { x: Math.PI, y: 0, z: 0 },
        position: { x: x + dx, y: top, z },
      });
    batches.petals.add(hang(long, wisteria.radius, 0));
    batches.petals.add(
      hang(
        short,
        wisteria.radius * wisteria.side.radius,
        wisteria.side.offset * (random() < HALF ? -1 : 1),
      ),
    );
  }
}
