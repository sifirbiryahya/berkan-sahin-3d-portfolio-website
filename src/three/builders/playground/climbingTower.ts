import { PLAYGROUND_COLORS, SLIDE, TOWER } from "@/config/park";

import { coneGeometry, place } from "@/three/geometry/shapes";

import { block, styled } from "../parts/style";

import { bar, emptyPlaygroundParts, type PlaygroundParts } from "./parts";

const PYRAMID_SIDES = 4;
/** A square pyramid has its edges on the diagonals: turned by half a side's angle they run along the deck's. */
const EIGHTH_TURN = Math.PI / PYRAMID_SIDES;

/**
 * The climbing tower, centred on its item: four posts, a deck at the slide platform's height, rails
 * on its west, north and east sides, a pyramid roof and a net leaning against the west face. The
 * posts, the roof and the net are painted, the deck and the rails timber.
 */
export function climbingTowerParts(): PlaygroundParts {
  const { size, platformThickness, postSize, rail, roof, net } = TOWER;
  const parts = emptyPlaygroundParts();
  const half = size / 2;
  const deck = SLIDE.platform.height;
  const postTop = deck + roof.clearance;

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      parts.paint.push(
        block({
          size: { x: postSize, y: postTop, z: postSize },
          at: { x: sx * (half - postSize / 2), y: postTop / 2, z: sz * (half - postSize / 2) },
          surface: null,
          color: PLAYGROUND_COLORS.frame,
          omit: ["ny"],
        }),
      );
    }
  }
  parts.wood.push(
    block({
      size: { x: size, y: platformThickness, z: size },
      at: { x: 0, y: deck - platformThickness / 2, z: 0 },
      surface: "timber",
      color: PLAYGROUND_COLORS.wood,
    }),
  );
  // Rails along the three open sides (the south side joins the slide's platform).
  for (const side of [-1, 1]) {
    parts.wood.push(
      block({
        size: { x: rail.size, y: rail.size, z: size },
        at: { x: side * (half - postSize / 2), y: deck + rail.height, z: 0 },
        surface: "timber",
        color: PLAYGROUND_COLORS.wood,
      }),
    );
  }
  parts.wood.push(
    block({
      size: { x: size, y: rail.size, z: rail.size },
      at: { x: 0, y: deck + rail.height, z: -(half - postSize / 2) },
      surface: "timber",
      color: PLAYGROUND_COLORS.wood,
    }),
  );

  // The roof: a four-sided pyramid turned so its edges run along the deck's.
  const reach = (half + roof.overhang) * Math.SQRT2;
  const pyramid = place(coneGeometry(reach, roof.rise, PYRAMID_SIDES), {
    rotation: { x: 0, y: EIGHTH_TURN, z: 0 },
    position: { x: 0, y: postTop, z: 0 },
  });
  parts.paint.push(styled(pyramid, null, roof.color));

  // The net: uprights from the ground to the deck's west edge, rungs across them.
  const spread = size - postSize * 2;
  const footX = -half - net.run;
  const zAt = (index: number) => -spread / 2 + (spread * index) / (net.uprights - 1);
  for (let i = 0; i < net.uprights; i += 1) {
    parts.paint.push(
      bar(
        { x: footX, y: 0, z: zAt(i) },
        { x: -half, y: deck, z: zAt(i) },
        net.barSize,
        net.color,
        false,
      ),
    );
  }
  for (let r = 1; r <= net.rungs; r += 1) {
    const t = r / (net.rungs + 1);
    parts.paint.push(
      bar(
        { x: footX + net.run * t, y: deck * t, z: -spread / 2 },
        { x: footX + net.run * t, y: deck * t, z: spread / 2 },
        net.barSize,
        net.color,
        false,
      ),
    );
  }
  return parts;
}
