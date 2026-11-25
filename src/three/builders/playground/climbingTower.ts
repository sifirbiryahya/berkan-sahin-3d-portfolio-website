import {
  PLAYGROUND_COLORS,
  PLAYGROUND_DETAIL,
  SLIDE,
  TOWER,
  type PlaygroundDetail,
} from "@/config/park";

import { coneGeometry, place } from "@/three/geometry/shapes";

import { tube } from "../gym/kit";
import { block, styled } from "../parts/style";

import { boltHead } from "./hardware";
import { bar, emptyPlaygroundParts, type PlaygroundParts } from "./parts";

const PYRAMID_SIDES = 4;
/** A square pyramid has its edges on the diagonals: turned by half a side's angle they run along the deck's. */
const EIGHTH_TURN = Math.PI / PYRAMID_SIDES;

/**
 * The climbing tower, centred on its item: four posts, a deck at the slide platform's height, rails
 * on its west, north and east sides, a pyramid roof and a net leaning against the west face. The
 * posts, the roof and the net are painted (navy posts, an oxblood roof), the deck is timber and the
 * rails are stainless steel (with bolt heads in the posts).
 */
export function climbingTowerParts(detail: PlaygroundDetail): PlaygroundParts {
  const { size, platformThickness, postSize, rail, roof, net } = TOWER;
  const parts = emptyPlaygroundParts();
  const half = size / 2;
  const deck = SLIDE.platform.height;
  const postTop = deck + roof.clearance;

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const x = sx * (half - postSize / 2);
      const z = sz * (half - postSize / 2);
      parts.paint.push(
        block({
          size: { x: postSize, y: postTop, z: postSize },
          at: { x, y: postTop / 2, z },
          surface: null,
          color: PLAYGROUND_COLORS.frame,
          omit: ["ny"],
        }),
      );
      if (detail.bolts) {
        // Bolts through each post into the deck's edge, on the post's outer face.
        for (const dy of PLAYGROUND_DETAIL.postBolts.tower) {
          parts.metal.push(
            boltHead({ x: x + sx * (postSize / 2), y: deck + dy, z }, "x", sx === 1 ? 1 : -1),
          );
        }
      }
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
  const railY = deck + rail.height;
  const railSides = PLAYGROUND_DETAIL.tubeSides;
  for (const side of [-1, 1]) {
    const x = side * (half - postSize / 2);
    parts.metal.push(
      tube(
        { x, y: railY, z: -half },
        { x, y: railY, z: half },
        rail.size / 2,
        railSides,
        PLAYGROUND_COLORS.steel,
        true,
      ),
    );
  }
  const backZ = -(half - postSize / 2);
  parts.metal.push(
    tube(
      { x: -half, y: railY, z: backZ },
      { x: half, y: railY, z: backZ },
      rail.size / 2,
      railSides,
      PLAYGROUND_COLORS.steel,
      true,
    ),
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
