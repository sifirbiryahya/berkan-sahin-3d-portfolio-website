import { PLAYGROUND_COLORS, SPRING_RIDER } from "@/config/park";

import { cylinderGeometry, place } from "@/three/geometry/shapes";

import { block, styled } from "../parts/style";

import { emptyPlaygroundParts, type PlaygroundParts } from "./parts";

/** The round base is cut into twice as many sides as the spring. */
const BASE_SIDE_FACTOR = 2;

/**
 * A spring rider, centred on its item and facing +z: a round base, a spring, a body in the shape of
 * a little animal with a head, two ears and a handle. All painted (it is for show).
 */
export function springRiderParts(color: string): PlaygroundParts {
  const { base, spring, body, head, ear, handle } = SPRING_RIDER;
  const parts = emptyPlaygroundParts();
  parts.paint.push(
    styled(
      cylinderGeometry(base.radius, base.radius, base.height, spring.segments * BASE_SIDE_FACTOR),
      null,
      PLAYGROUND_COLORS.frameDark,
    ),
    styled(
      place(cylinderGeometry(spring.radius, spring.radius, spring.height, spring.segments), {
        position: { x: 0, y: base.height, z: 0 },
      }),
      null,
      PLAYGROUND_COLORS.chain,
    ),
  );
  const bodyY = base.height + spring.height;
  parts.paint.push(
    block({
      size: { x: body.width, y: body.height, z: body.length },
      at: { x: 0, y: bodyY + body.height / 2, z: 0 },
      surface: null,
      color,
    }),
    block({
      size: { x: head.size, y: head.size, z: head.size },
      at: { x: 0, y: bodyY + body.height / 2 + head.up, z: head.forward },
      surface: null,
      color,
    }),
  );
  for (const side of [-1, 1]) {
    parts.paint.push(
      block({
        size: { x: ear.size, y: ear.height, z: ear.size },
        at: {
          x: side * (ear.spread + ear.size / 2),
          y: bodyY + body.height / 2 + head.up + (head.size + ear.height) / 2,
          z: head.forward,
        },
        surface: null,
        color: PLAYGROUND_COLORS.frameDark,
        omit: ["ny"],
      }),
    );
  }
  parts.paint.push(
    block({
      size: { x: handle.width, y: handle.size, z: handle.size },
      at: { x: 0, y: bodyY + body.height + handle.height, z: head.forward / 2 },
      surface: null,
      color: PLAYGROUND_COLORS.yellow,
    }),
  );
  return parts;
}
