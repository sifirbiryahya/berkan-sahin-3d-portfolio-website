import {
  PLAYGROUND_COLORS,
  PLAYGROUND_DETAIL,
  SLIDE,
  SLIDE_CHUTE_RUN,
  type PlaygroundDetail,
} from "@/config/park";

import { boxGeometry, place } from "@/three/geometry/shapes";

import { tube } from "../gym/kit";
import { block, styled } from "../parts/style";

import { boltHead } from "./hardware";
import { bar, emptyPlaygroundParts, type PlaygroundParts } from "./parts";

/**
 * The slide, centred on its platform: the ladder climbs at the back (-z), the chute runs down to
 * the front (+z). The posts and the ladder's rails are navy painted steel, the platform is timber,
 * the guard rails, the rungs and the chute (a polished slab between two low walls) are stainless
 * steel on the metal material; bolt heads hold the platform's corners and the rails' ends.
 */
export function slideParts(detail: PlaygroundDetail): PlaygroundParts {
  const { platform, postSize, rail, ladder, chute } = SLIDE;
  const parts = emptyPlaygroundParts();
  const half = platform.size / 2;
  const top = platform.height;

  // Four posts, the back two rise further and carry the side rails.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const height = top + (sz < 0 ? rail.height : 0);
      const x = sx * (half - postSize / 2);
      const z = sz * (half - postSize / 2);
      parts.paint.push(
        block({
          size: { x: postSize, y: height, z: postSize },
          at: { x, y: height / 2, z },
          surface: null,
          color: PLAYGROUND_COLORS.frame,
          omit: ["ny"],
        }),
      );
      if (detail.bolts) {
        // Two bolts through the post into the platform's edge, on its outer face.
        for (const dy of PLAYGROUND_DETAIL.postBolts.slide) {
          parts.metal.push(
            boltHead({ x: x + sx * (postSize / 2), y: top + dy, z }, "x", sx === 1 ? 1 : -1),
          );
        }
      }
    }
    // Side rail from the back post, sloping down to the front of the platform: a stainless bar.
    parts.metal.push(
      bar(
        { x: sx * (half - postSize / 2), y: top + rail.height, z: -half },
        { x: sx * (half - postSize / 2), y: top + rail.height * rail.frontShare, z: half },
        rail.size,
        PLAYGROUND_COLORS.steel,
        false,
      ),
    );
  }
  parts.wood.push(
    block({
      size: { x: platform.size, y: platform.thickness, z: platform.size },
      at: { x: 0, y: top - platform.thickness / 2, z: 0 },
      surface: "timber",
      color: PLAYGROUND_COLORS.wood,
    }),
  );

  // The ladder: two painted rails from the ground behind the platform up to its back edge, and
  // stainless rungs.
  const footZ = -half - ladder.run;
  for (const sx of [-1, 1]) {
    const x = (sx * ladder.width) / 2;
    parts.paint.push(
      bar(
        { x, y: 0, z: footZ },
        { x, y: top, z: -half },
        ladder.railSize,
        PLAYGROUND_COLORS.frame,
        false,
      ),
    );
  }
  for (let i = 1; i <= ladder.rungs; i += 1) {
    const t = i / (ladder.rungs + 1);
    const y = top * t;
    const z = footZ + ladder.run * t;
    parts.metal.push(
      tube(
        { x: -ladder.width / 2, y, z },
        { x: ladder.width / 2, y, z },
        ladder.rungSize / 2,
        PLAYGROUND_DETAIL.tubeSides,
        PLAYGROUND_COLORS.steel,
        true,
      ),
    );
  }

  // The chute: a polished stainless slab from the platform's front edge to the ground, between two
  // low stainless walls.
  const slope = Math.atan2(top, SLIDE_CHUTE_RUN);
  const centre = { x: 0, y: top / 2, z: half + SLIDE_CHUTE_RUN / 2 };
  const slab = (width: number, height: number, x: number, lift: number, color: string) => {
    const geometry = boxGeometry({ x: width, y: height, z: chute.length });
    place(geometry, { position: { x, y: lift, z: 0 } });
    place(geometry, { rotation: { x: slope, y: 0, z: 0 }, position: centre });
    return styled(geometry, null, color);
  };
  parts.metal.push(slab(chute.width, chute.thickness, 0, 0, PLAYGROUND_COLORS.steel));
  for (const sx of [-1, 1]) {
    parts.metal.push(
      slab(
        chute.wallThickness,
        chute.wallHeight,
        (sx * (chute.width - chute.wallThickness)) / 2,
        chute.wallHeight / 2,
        PLAYGROUND_COLORS.chain,
      ),
    );
  }
  return parts;
}
