import { Color, type BufferGeometry } from "three";

import { GROUND } from "@/config/scenery";
import { DOOR_LANES } from "@/config/props";
import { FOUNTAIN } from "@/config/world";

import { paintBy } from "@/three/geometry/attributes";
import { mergeOrThrow } from "@/three/geometry/merge";
import { mulberry32, type Random } from "@/three/geometry/rng";
import { trianglesGeometry } from "@/three/geometry/solid";
import { applyWorldUV } from "@/three/geometry/uv";
import { surfaceUV } from "@/three/materials/surfaces";
import type { Vec3 } from "@/lib/geometry";

/**
 * The cobble inlay of the plaza: tinted stones laid just above the disc, drawn with the same
 * paving material (so they share its draw call and its texture). A ring of alternating stones
 * round the fountain and a path of stone rows from every door to the fountain.
 */

const BELOW: Vec3 = { x: 0, y: -1, z: 0 };
const FULL_TURN = Math.PI * 2;
/** Every other row is shifted by half a stone, so the joints do not line up. */
const HALF_STONE = 1 / 2;

/** One stone: a flat quad on the ground with four corners (x, z) and a colour. */
interface Stone {
  corners: readonly (readonly [number, number])[];
  lift: number;
  color: Color;
}

function varied(base: Color, random: Random, jitter: number): Color {
  return base.clone().multiplyScalar(1 + (random() * 2 - 1) * jitter);
}

function ringStones(random: Random): Stone[] {
  const { stone, rings, ringLift } = GROUND.plaza.inlay;
  const stones: Stone[] = [];
  for (const ring of rings) {
    const columns = Math.round((FULL_TURN * ring.radius) / stone.length);
    const first = ring.radius - (ring.rows.length * stone.width) / 2;
    ring.rows.forEach((colors, row) => {
      const inner = first + row * stone.width + stone.gap / 2;
      const outer = first + (row + 1) * stone.width - stone.gap / 2;
      // Rows are staggered by half a stone, so the joints do not line up.
      const stagger = row % 2 === 0 ? 0 : HALF_STONE;
      for (let column = 0; column < columns; column += 1) {
        const a0 = ((column + stagger) / columns) * FULL_TURN;
        const a1 = ((column + stagger + 1) / columns) * FULL_TURN - stone.gap / ring.radius;
        const colorName = colors[column % colors.length] ?? "#ffffff";
        stones.push({
          corners: [
            [Math.cos(a0) * inner, Math.sin(a0) * inner],
            [Math.cos(a1) * inner, Math.sin(a1) * inner],
            [Math.cos(a1) * outer, Math.sin(a1) * outer],
            [Math.cos(a0) * outer, Math.sin(a0) * outer],
          ],
          lift: ringLift,
          color: varied(new Color(colorName), random, stone.jitter),
        });
      }
    });
  }
  return stones;
}

function pathStones(random: Random): Stone[] {
  const { stone, path, pathLift } = GROUND.plaza.inlay;
  const stones: Stone[] = [];
  for (const lane of DOOR_LANES) {
    const dx = lane.to.x - lane.from.x;
    const dz = lane.to.z - lane.from.z;
    const length = Math.hypot(dx, dz);
    const along = { x: dx / length, z: dz / length };
    const across = { x: -along.z, z: along.x };
    const start = -path.extend;
    const columns = Math.round((length - start) / stone.length);
    const step = (length - start) / columns;
    const firstRow = -(path.rows.length * stone.width) / 2;
    for (const [row, colors] of path.rows.entries()) {
      const r0 = firstRow + row * stone.width + stone.gap / 2;
      const r1 = firstRow + (row + 1) * stone.width - stone.gap / 2;
      const stagger = row % 2 === 0 ? 0 : HALF_STONE;
      for (let column = 0; column < columns; column += 1) {
        const t0 = start + (column + stagger) * step;
        const t1 = Math.min(length, t0 + step - stone.gap);
        if (t1 <= t0) continue;
        const point = (t: number, r: number): [number, number] => [
          lane.from.x + along.x * t + across.x * r,
          lane.from.z + along.z * t + across.z * r,
        ];
        const colorName = colors[column % colors.length] ?? "#ffffff";
        stones.push({
          corners: [point(t0, r0), point(t1, r0), point(t1, r1), point(t0, r1)],
          lift: pathLift,
          color: varied(new Color(colorName), random, stone.jitter),
        });
      }
    }
  }
  return stones;
}

/** Stones whose centre falls inside the fountain's keep-out circle are dropped (the basin stands there). */
function keepOutsideFountain(stones: readonly Stone[]): Stone[] {
  return stones.filter((stone) => {
    const count = stone.corners.length;
    const cx = stone.corners.reduce((sum, [x]) => sum + x, 0) / count;
    const cz = stone.corners.reduce((sum, [, z]) => sum + z, 0) / count;
    return Math.hypot(cx - FOUNTAIN.position.x, cz - FOUNTAIN.position.z) > FOUNTAIN.keepOutRadius;
  });
}

/** The inlay stones as one geometry (paving UV, vertex colours). `shade` bakes occlusion into the colours. */
export function plazaInlayGeometry(shade: (x: number, z: number) => number): BufferGeometry {
  const random = mulberry32(GROUND.plaza.inlay.seed);
  const stones = keepOutsideFountain([...ringStones(random), ...pathStones(random)]);
  const { tileSizeM, aspect } = surfaceUV("paving");
  const parts = stones.map((stone) => {
    const [a, b, c, d] = stone.corners;
    if (!a || !b || !c || !d) throw new Error("A stone needs four corners");
    const at = ([x, z]: readonly [number, number]): Vec3 => ({ x, y: stone.lift, z });
    const geometry = trianglesGeometry(
      [
        [at(a), at(b), at(c)],
        [at(a), at(c), at(d)],
      ],
      BELOW,
    );
    applyWorldUV(geometry, tileSizeM, aspect);
    return paintBy(geometry, (position, out) => {
      out.copy(stone.color).multiplyScalar(shade(position.x, position.z));
    });
  });
  return mergeOrThrow(parts, "inlay");
}
