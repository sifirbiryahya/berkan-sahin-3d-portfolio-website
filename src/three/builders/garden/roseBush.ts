import type { BufferGeometry } from "three";

import { GARDEN_COLORS, ROSE_BUSH } from "@/config/garden";

import { paint } from "@/three/geometry/attributes";
import { between, mulberry32 } from "@/three/geometry/rng";
import { icosphereGeometry, jitterVertices, place } from "@/three/geometry/shapes";

/** Lumps and blossoms are plain icosahedra (20 triangles each). */
const DETAIL = 0;
const FULL_TURN = Math.PI * 2;

export interface RoseBushParts {
  leaves: BufferGeometry[];
  blossoms: BufferGeometry[];
}

/**
 * One rose bush standing on y = 0: a few jittered leafy lumps and small blossoms round their tops.
 * The blossoms are painted `bloom` (or white, for instanced bushes that are tinted per instance).
 */
export function roseBushParts(seed: number, bloom: string): RoseBushParts {
  const random = mulberry32(ROSE_BUSH.seed + seed);
  const { lumps, jitter, blossoms } = ROSE_BUSH;
  const leaves = lumps.map((lump, index) => {
    const sphere = jitterVertices(icosphereGeometry(lump.radius, DETAIL), jitter, random);
    place(sphere, { position: { x: lump.x, y: lump.y, z: lump.z } });
    return paint(sphere, index === 0 ? GARDEN_COLORS.leaf : GARDEN_COLORS.leafLight);
  });
  const flowers = Array.from({ length: blossoms.count }, () => {
    const angle = random() * FULL_TURN;
    const reach = blossoms.spread * Math.sqrt(random());
    const blossom = place(icosphereGeometry(blossoms.radius, DETAIL), {
      position: {
        x: Math.cos(angle) * reach,
        y: between(random, blossoms.minY, blossoms.maxY),
        z: Math.sin(angle) * reach,
      },
    });
    return paint(blossom, bloom);
  });
  return { leaves, blossoms: flowers };
}
