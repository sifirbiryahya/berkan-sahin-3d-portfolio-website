import type { Matrix4 } from "three";

import { LAMP_POST } from "@/config/lampPost";

import type { MeshBatch } from "@/three/geometry/batch";
import { coneGeometry, place } from "@/three/geometry/shapes";

import { block, styled } from "./style";

/** The batches a lamp post is drawn with; `metal` may be a plain batch where a district has no metal mesh. */
export interface LampPostBatches {
  flat: MeshBatch;
  metal: MeshBatch;
  glass: MeshBatch;
}

/** One lamp post (`LAMP_POST`), standing where `matrix` puts it. Its pool of light is `nightPools.ts`. */
export function addLampPost(batches: LampPostBatches, matrix: Matrix4): void {
  const { base, post, head, cap } = LAMP_POST;
  batches.flat.add(
    block({
      size: { x: base.size, y: base.height, z: base.size },
      at: { x: 0, y: base.height / 2, z: 0 },
      surface: null,
      color: base.color,
      omit: ["ny"],
    }),
    matrix,
  );
  // The post is dark painted steel, drawn with the shiny metal: a thin square tube under the head.
  batches.metal.add(
    block({
      size: { x: post.size, y: post.height, z: post.size },
      at: { x: 0, y: base.height + post.height / 2, z: 0 },
      surface: null,
      color: post.color,
    }),
    matrix,
  );
  const headY = base.height + post.height;
  // The head is warm glass (unlit): it shines at night, and a pool of light lies under it.
  batches.glass.add(
    block({
      size: { x: head.size, y: head.height, z: head.size },
      at: { x: 0, y: headY + head.height / 2, z: 0 },
      surface: null,
      color: head.color,
    }),
    matrix,
  );
  batches.flat.add(
    styled(
      place(coneGeometry(cap.radius, cap.height, cap.segments), {
        position: { x: 0, y: headY + head.height, z: 0 },
      }),
      null,
      cap.color,
    ),
    matrix,
  );
}
