import type { BufferGeometry } from "three";

import { CLUTTER } from "@/config/props";
import { degToRad } from "@/lib/geometry";

import { between, mulberry32 } from "@/three/geometry/rng";
import { boxGeometry, cylinderGeometry, icosphereGeometry, place } from "@/three/geometry/shapes";

import { block, styled } from "./style";

/**
 * The parts of the larger plaza props (well, flower bed, sack, crate stack) as geometry lists, one
 * list per material batch. `createClutter` merges them. Every part stands on y = 0.
 */

const LUMP_DETAIL = 0;
const SACK_DETAIL = 1;
/** Seed base of the blossom scatter of the flower beds (any fixed number). */
const BED_SEED = 23;
const BEAM_SEGMENTS = 6;
const BUCKET_SEGMENTS = 8;
const QUARTER_TURN = Math.PI / 2;

export interface PartLists {
  wood: BufferGeometry[];
  cloth: BufferGeometry[];
  stone: BufferGeometry[];
}

/** An empty list set. */
export function emptyParts(): PartLists {
  return { wood: [], cloth: [], stone: [] };
}

/** Two crates side by side and a third on top, turned a little (`crate` builds one crate). */
export function crateStackParts(crate: () => BufferGeometry[]): BufferGeometry[] {
  const { size } = CLUTTER.crate;
  const { sideOffset, topTurnDeg } = CLUTTER.stack;
  const at = (x: number, y: number, yawDeg: number): BufferGeometry[] =>
    crate().map((part) =>
      place(part, { position: { x, y, z: 0 }, rotation: { x: 0, y: degToRad(yawDeg), z: 0 } }),
    );
  return [...at(-sideOffset, 0, 0), ...at(sideOffset, 0, -topTurnDeg), ...at(0, size, topTurnDeg)];
}

/** A well: a stone ring with dark water, two posts with a beam and bucket, a pitched roof. */
export function wellParts(): PartLists {
  const { radius, height, segments, stone, water, waterDrop } = CLUTTER.well;
  const { post, beam, roof, bucket } = CLUTTER.well;
  const parts = emptyParts();

  parts.stone.push(styled(cylinderGeometry(radius, radius, height, segments), "stone", stone));
  const inner = radius * CLUTTER.well.waterShare;
  parts.cloth.push(
    styled(
      place(cylinderGeometry(inner, inner, waterDrop, segments), {
        position: { x: 0, y: height - waterDrop + CLUTTER.well.waterLift, z: 0 },
      }),
      null,
      water,
    ),
  );

  for (const side of [-1, 1]) {
    parts.wood.push(
      block({
        size: { x: post.size, y: post.height, z: post.size },
        at: { x: side * post.spread, y: post.height / 2, z: 0 },
        surface: "timber",
        color: post.wood,
        omit: ["ny"],
      }),
    );
  }
  parts.wood.push(
    styled(
      place(cylinderGeometry(beam.radius, beam.radius, post.spread * 2, BEAM_SEGMENTS), {
        position: { x: 0, y: beam.y, z: 0 },
        rotation: { x: 0, y: 0, z: QUARTER_TURN },
      }),
      "timber",
      beam.wood,
    ),
    styled(
      place(
        cylinderGeometry(bucket.radiusTop, bucket.radiusBottom, bucket.height, BUCKET_SEGMENTS),
        {
          position: { x: 0, y: bucket.y, z: 0 },
        },
      ),
      "timber",
      bucket.wood,
    ),
  );

  // Two slabs lean against each other over the ridge (along x): each tilts about x.
  const run = roof.depth / 2;
  const slope = Math.atan2(roof.rise, run);
  for (const side of [-1, 1]) {
    parts.cloth.push(
      styled(
        place(boxGeometry({ x: roof.width, y: roof.thickness, z: Math.hypot(run, roof.rise) }), {
          position: { x: 0, y: roof.lift + roof.rise / 2, z: (side * run) / 2 },
          rotation: { x: side * slope, y: 0, z: 0 },
        }),
        null,
        roof.color,
      ),
    );
  }
  return parts;
}

/** A round flower bed (kerb in stone; soil, leaves and blossoms as coloured lumps). */
export function flowerBedParts(index: number): PartLists {
  const { radius, height, segments, stone, soil, leaf, bloom, palettes } = CLUTTER.bed;
  const random = mulberry32(BED_SEED + index);
  const palette = palettes[index % palettes.length] ?? palettes[0] ?? [];
  const parts = emptyParts();

  parts.stone.push(styled(cylinderGeometry(radius, radius, height, segments), "stone", stone));
  parts.cloth.push(
    styled(
      cylinderGeometry(soil.radius, soil.radius, height + soil.lift, segments),
      null,
      soil.color,
    ),
  );
  const lump = (size: number, reach: number, y: number, color: string): BufferGeometry => {
    const angle = between(random, 0, Math.PI * 2);
    const distance = reach * Math.sqrt(random());
    return styled(
      place(icosphereGeometry(size, LUMP_DETAIL), {
        position: {
          x: Math.cos(angle) * distance,
          y: y + between(random, 0, size / 2),
          z: Math.sin(angle) * distance,
        },
      }),
      null,
      color,
    );
  };
  for (let i = 0; i < leaf.count; i += 1) {
    parts.cloth.push(lump(leaf.radius, leaf.spread, leaf.y, leaf.color));
  }
  for (let i = 0; i < bloom.count; i += 1) {
    parts.cloth.push(
      lump(bloom.radius, bloom.spread, bloom.y, palette[i % palette.length] ?? "#fff"),
    );
  }
  return parts;
}

/** A sack: a squashed lump and a small tied neck (colours cycle with `index`). */
export function sackParts(index: number): BufferGeometry[] {
  const { radius, squash, neck, colors, tie } = CLUTTER.sack;
  const body = place(icosphereGeometry(radius, SACK_DETAIL), {
    position: { x: 0, y: radius * squash.y, z: 0 },
    scale: squash,
  });
  const top = place(icosphereGeometry(neck.radius, LUMP_DETAIL), {
    position: { x: 0, y: neck.y, z: 0 },
  });
  return [styled(body, null, colors[index % colors.length] ?? colors[0]), styled(top, null, tie)];
}
