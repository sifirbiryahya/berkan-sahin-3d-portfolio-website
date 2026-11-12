import { PLAYGROUND_COLORS, SLIDE, SLIDE_CHUTE_RUN } from "@/config/playground";

import { boxGeometry, place } from "@/three/geometry/shapes";

import { block, styled } from "../parts/style";

import { bar, emptyPlaygroundParts, type PlaygroundParts } from "./parts";

/**
 * The slide, centred on its platform: the ladder climbs at the back (-z), the chute runs down to
 * the front (+z). Posts and chute are painted, the platform, ladder and rails are timber.
 */
export function slideParts(): PlaygroundParts {
  const { platform, postSize, rail, ladder, chute } = SLIDE;
  const parts = emptyPlaygroundParts();
  const half = platform.size / 2;
  const top = platform.height;

  // Four posts, the back two rise further and carry the side rails.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const height = top + (sz < 0 ? rail.height : 0);
      parts.paint.push(
        block({
          size: { x: postSize, y: height, z: postSize },
          at: { x: sx * (half - postSize / 2), y: height / 2, z: sz * (half - postSize / 2) },
          surface: null,
          color: PLAYGROUND_COLORS.frame,
          omit: ["ny"],
        }),
      );
    }
    // Side rail from the back post, sloping down to the front of the platform.
    parts.wood.push(
      bar(
        { x: sx * (half - postSize / 2), y: top + rail.height, z: -half },
        { x: sx * (half - postSize / 2), y: top + rail.height * rail.frontShare, z: half },
        rail.size,
        PLAYGROUND_COLORS.wood,
        true,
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

  // The ladder: two rails from the ground behind the platform up to its back edge, and rungs.
  const footZ = -half - ladder.run;
  for (const sx of [-1, 1]) {
    const x = (sx * ladder.width) / 2;
    parts.wood.push(
      bar(
        { x, y: 0, z: footZ },
        { x, y: top, z: -half },
        ladder.railSize,
        PLAYGROUND_COLORS.wood,
        true,
      ),
    );
  }
  for (let i = 1; i <= ladder.rungs; i += 1) {
    const t = i / (ladder.rungs + 1);
    parts.wood.push(
      block({
        size: { x: ladder.width, y: ladder.rungSize, z: ladder.rungSize },
        at: { x: 0, y: top * t, z: footZ + ladder.run * t },
        surface: "timber",
        color: PLAYGROUND_COLORS.wood,
      }),
    );
  }

  // The chute: a sloping slab from the platform's front edge to the ground, and two low walls.
  const slope = Math.atan2(top, SLIDE_CHUTE_RUN);
  const centre = { x: 0, y: top / 2, z: half + SLIDE_CHUTE_RUN / 2 };
  const slab = (width: number, height: number, x: number, lift: number, color: string) => {
    const geometry = boxGeometry({ x: width, y: height, z: chute.length });
    place(geometry, { position: { x, y: lift, z: 0 } });
    place(geometry, { rotation: { x: slope, y: 0, z: 0 }, position: centre });
    return styled(geometry, null, color);
  };
  parts.paint.push(slab(chute.width, chute.thickness, 0, 0, PLAYGROUND_COLORS.yellow));
  for (const sx of [-1, 1]) {
    parts.paint.push(
      slab(
        chute.wallThickness,
        chute.wallHeight,
        (sx * (chute.width - chute.wallThickness)) / 2,
        chute.wallHeight / 2,
        PLAYGROUND_COLORS.red,
      ),
    );
  }
  return parts;
}
