import { Color, Group, Mesh, type BufferGeometry } from "three";

import { AO, FOUNTAIN_BUILD, HOUSE } from "@/config/builders";
import { TREES } from "@/config/props";
import { GROUND, LAND_RADIUS, QUAY_INNER_X } from "@/config/scenery";
import { COAST_X, FOUNTAIN, PLAZA, WORLD_HOUSE_LIST } from "@/config/world";
import { degToRad, type Vec3 } from "@/lib/geometry";

import { bakeAo, paint, paintBy, prepare } from "@/three/geometry/attributes";
import {
  contactAo,
  distanceToCircle,
  distanceToRect,
  type FootprintRect,
} from "@/three/geometry/ao";
import { MeshBatch } from "@/three/geometry/batch";
import { mulberry32 } from "@/three/geometry/rng";
import { place, quadGeometry } from "@/three/geometry/shapes";
import { trianglesGeometry } from "@/three/geometry/solid";
import { applyWorldUV } from "@/three/geometry/uv";
import type { MaterialSet } from "@/three/materials/createMaterialSet";
import { surfaceUV } from "@/three/materials/surfaces";

import { block } from "./parts/style";

const QUARTER_TURN = Math.PI / 2;
/** Triangles smaller than this (squared edge cross product) are dropped: rings squashed on the quay line. */
const MIN_AREA = 1e-6;
const BELOW: Vec3 = { x: 0, y: -1, z: 0 };
const HASH_SCALE = 1000;
const HASH_X = 73_856_093;
const HASH_Z = 19_349_663;

/** A random number in [0, 1) that depends only on the position: shared vertices get the same colour. */
function hashUnit(x: number, z: number): number {
  const seed =
    Math.imul(Math.round(x * HASH_SCALE), HASH_X) ^
    Math.imul(Math.round(z * HASH_SCALE), HASH_Z) ^
    GROUND.seed;
  return mulberry32(seed)();
}

type Triangle = [Vec3, Vec3, Vec3];

/**
 * Triangles of a polar grid: rings at the given radii (a radius of 0 is a single centre point)
 * with `segments` points each. Points east of the quay line are pulled onto it, so the land ends
 * in a straight edge at the coping.
 */
function ringTriangles(radii: readonly number[], segments: number): Triangle[] {
  const point = (radius: number, k: number): Vec3 => {
    const angle = (k / segments) * Math.PI * 2;
    return {
      x: Math.min(Math.cos(angle) * radius, QUAY_INNER_X),
      y: 0,
      z: Math.sin(angle) * radius,
    };
  };
  const triangles: Triangle[] = [];
  for (let ring = 0; ring + 1 < radii.length; ring += 1) {
    const inner = radii[ring];
    const outer = radii[ring + 1];
    if (inner === undefined || outer === undefined) continue;
    for (let k = 0; k < segments; k += 1) {
      const o0 = point(outer, k);
      const o1 = point(outer, k + 1);
      if (inner === 0) {
        triangles.push([point(0, 0), o0, o1]);
      } else {
        const i0 = point(inner, k);
        const i1 = point(inner, k + 1);
        triangles.push([i0, o0, o1], [i0, o1, i1]);
      }
    }
  }
  return triangles.filter(([a, b, c]) => {
    const cross = (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x);
    return Math.abs(cross) > MIN_AREA;
  });
}

/** Colour stops from the plaza rim outwards: the plaza colour, then the land colours at their radii. */
function groundColor(radius: number, out: Color): Color {
  const stops = [
    { radius: PLAZA.radius, color: GROUND.plaza.color },
    ...GROUND.land.radii.map((r, i) => ({ radius: r, color: GROUND.land.colors[i] ?? "#ffffff" })),
  ];
  const first = stops[0];
  if (!first || radius <= first.radius) return out.set(first?.color ?? GROUND.plaza.color);
  for (let i = 1; i < stops.length; i += 1) {
    const from = stops[i - 1];
    const to = stops[i];
    if (from && to && radius <= to.radius) {
      const t = (radius - from.radius) / (to.radius - from.radius);
      return out.set(from.color).lerp(new Color(to.color), t);
    }
  }
  return out.set(stops[stops.length - 1]?.color ?? GROUND.plaza.color);
}

/** The plinths of the houses on the ground (the walls stand this far inside the stone edge). */
const HOUSE_RECTS: readonly FootprintRect[] = WORLD_HOUSE_LIST.map((house) => ({
  x: house.position.x,
  z: house.position.z,
  yaw: degToRad(house.yawDeg),
  halfWidth: house.footprint.width / 2 + HOUSE.plinth.overhang,
  halfDepth: house.footprint.depth / 2 + HOUSE.plinth.overhang,
}));
const TREE_SPOTS = [...TREES.round, ...TREES.cypress];

/**
 * Colour multiplier of a ground point for baked occlusion: dark against the house plinths, around
 * the stepped basin of the fountain and at the foot of trees. Only the cobbled disc is shaded: the
 * land beyond it is meshed too coarsely for a small shadow.
 */
export function groundAo(x: number, z: number): number {
  if (Math.hypot(x, z) > PLAZA.radius) return 1;
  const { house, fountain, tree } = AO.ground;
  let factor = 1;
  for (const rect of HOUSE_RECTS) {
    factor *= contactAo(distanceToRect(x, z, rect), house.radius, house.strength);
  }
  const basin = FOUNTAIN.basinRadius + FOUNTAIN_BUILD.step.extraRadius;
  factor *= contactAo(
    distanceToCircle(x, z, FOUNTAIN.position.x, FOUNTAIN.position.z, basin),
    fountain.radius,
    fountain.strength,
  );
  for (const spot of TREE_SPOTS) {
    const scale = spot.scale ?? 1;
    const distance = distanceToCircle(x, z, spot.x, spot.z, tree.trunkRadius * scale);
    factor *= contactAo(distance, tree.radius * scale, tree.strength);
  }
  return factor;
}

function cobbles(): BufferGeometry {
  const { ringCount, segments, jitter } = GROUND.plaza;
  const discRadii = Array.from({ length: ringCount + 1 }, (_, i) => (PLAZA.radius * i) / ringCount);
  const landRadii = [PLAZA.radius, ...GROUND.land.radii];
  const geometry = prepare(
    trianglesGeometry(
      [...ringTriangles(discRadii, segments), ...ringTriangles(landRadii, segments)],
      BELOW,
    ),
  );
  const { tileSizeM, aspect } = surfaceUV("paving");
  applyWorldUV(geometry, tileSizeM, aspect);
  paintBy(geometry, (position, out) => {
    groundColor(Math.hypot(position.x, position.z), out);
    out.multiplyScalar(1 + (hashUnit(position.x, position.z) * 2 - 1) * jitter);
  });
  return bakeAo(geometry, (position) => groundAo(position.x, position.z));
}

/**
 * The ground: a cobbled plaza disc (about 1.3k triangles, +-6 % colour jitter per vertex) fading
 * into the land around it, a rock quay edge along COAST_X, a flat far land underneath, and the
 * invisible picking plane "ground-pick" (raycast target for walking; the sea is not part of it).
 */
export function createGround(mats: MaterialSet): Group {
  const { quay, far } = GROUND;

  const quayBatch = new MeshBatch().add(
    block({
      size: { x: quay.thickness, y: -quay.bottom, z: quay.zMax - quay.zMin },
      at: { x: COAST_X - quay.thickness / 2, y: quay.bottom / 2, z: (quay.zMin + quay.zMax) / 2 },
      surface: "rock",
      color: quay.color,
      omit: ["nx", "ny"],
    }),
  );

  const farWidth = COAST_X - far.minX;
  const farDepth = far.maxZ - far.minZ;
  const farLand = place(quadGeometry(farWidth, farDepth), {
    position: { x: far.minX + farWidth / 2, y: far.y, z: far.minZ + farDepth / 2 },
    rotation: { x: -QUARTER_TURN, y: 0, z: 0 },
  });

  const pickWidth = QUAY_INNER_X + LAND_RADIUS + GROUND.pickMargin * 2;
  const pick = place(quadGeometry(pickWidth, LAND_RADIUS * 2), {
    position: { x: (QUAY_INNER_X - LAND_RADIUS) / 2, y: 0, z: 0 },
    rotation: { x: -QUARTER_TURN, y: 0, z: 0 },
  });
  // Never drawn (visible = false) but still hit by raycasts, so it costs no draw call.
  const picker = new Mesh(paint(pick, far.color), mats.flat);
  picker.name = "ground-pick";
  picker.visible = false;

  const group = new Group();
  group.name = "ground";
  group.add(
    new MeshBatch().add(cobbles()).toMesh("plaza", mats.paving, { receive: true }),
    quayBatch.toMesh("quay", mats.rock, { receive: true }),
    new MeshBatch().add(paint(farLand, far.color)).toMesh("land-far", mats.flat, { receive: true }),
    picker,
  );
  return group;
}
