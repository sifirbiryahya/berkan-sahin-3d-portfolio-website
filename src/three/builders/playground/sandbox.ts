import { PLAYGROUND_COLORS, SANDBOX } from "@/config/playground";

import { coneGeometry, cylinderGeometry, place } from "@/three/geometry/shapes";

import { block, styled } from "../parts/style";

import { emptyPlaygroundParts, type PlaygroundParts } from "./parts";

/** A square sandbox centred on the item: a timber frame, the sand, a little heap and a bucket. */
export function sandboxParts(): PlaygroundParts {
  const { size, border, sandHeight, bucket, heap } = SANDBOX;
  const parts = emptyPlaygroundParts();
  const half = size / 2;
  for (const along of ["x", "z"] as const) {
    for (const side of [-1, 1]) {
      const offset = side * (half - border.thickness / 2);
      const length = along === "x" ? size : size - border.thickness * 2;
      parts.wood.push(
        block({
          size:
            along === "x"
              ? { x: length, y: border.height, z: border.thickness }
              : { x: border.thickness, y: border.height, z: length },
          at:
            along === "x"
              ? { x: 0, y: border.height / 2, z: offset }
              : { x: offset, y: border.height / 2, z: 0 },
          surface: "timber",
          color: PLAYGROUND_COLORS.wood,
          omit: ["ny"],
        }),
      );
    }
  }
  const inner = size - border.thickness * 2;
  parts.paint.push(
    block({
      size: { x: inner, y: sandHeight, z: inner },
      at: { x: 0, y: sandHeight / 2, z: 0 },
      surface: null,
      color: PLAYGROUND_COLORS.sand,
      omit: ["ny"],
    }),
  );
  parts.paint.push(
    styled(
      place(coneGeometry(heap.radius, heap.height, heap.segments), {
        position: { x: heap.at.x, y: sandHeight, z: heap.at.z },
      }),
      null,
      PLAYGROUND_COLORS.sand,
    ),
  );
  parts.paint.push(
    styled(
      place(
        cylinderGeometry(bucket.radiusTop, bucket.radiusBottom, bucket.height, bucket.segments),
        { position: { x: bucket.at.x, y: sandHeight, z: bucket.at.z } },
      ),
      null,
      PLAYGROUND_COLORS.red,
    ),
  );
  return parts;
}
