import { Color, Group, Mesh, type BufferGeometry } from "three";

import { AO, FOUNTAIN_BUILD, HOUSE, MATERIAL_GAIN } from "@/config/builders";
import { TEXTURES } from "@/config/materials";
import { LAND_COLORS } from "@/config/flora";
import { TREES } from "@/config/props";
import { WALK_BOUNDS } from "@/config/navigation";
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
import { smoothstep } from "@/three/geometry/math";
import { mulberry32 } from "@/three/geometry/rng";
import { place, quadGeometry } from "@/three/geometry/shapes";
import { trianglesGeometry } from "@/three/geometry/solid";
import { applyWorldUV } from "@/three/geometry/uv";
import type { MaterialSet } from "@/three/materials/createMaterialSet";
import { surfaceUV } from "@/three/materials/surfaces";

import { beachGeometry } from "./createBeach";
import { plazaInlayGeometry } from "./createInlay";
import { pathGeometries } from "./createPaths";
import { block } from "./parts/style";
import { farLandGeometry, landColor } from "./terrain";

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

/** Positions closer than 1 / this share a cache entry (the mesh repeats every vertex 3-6 times). */
const KEY_RESOLUTION = 1000;
const KEY_STRIDE = 1_000_000;

/** A function of a ground point, remembered per position: the heavy per-vertex work runs once per corner. */
function memoByPosition(
  compute: (x: number, z: number) => number,
): (x: number, z: number) => number {
  const cache = new Map<number, number>();
  return (x, z) => {
    const key = Math.round(x * KEY_RESOLUTION) * KEY_STRIDE + Math.round(z * KEY_RESOLUTION);
    let value = cache.get(key);
    if (value === undefined) {
      value = compute(x, z);
      cache.set(key, value);
    }
    return value;
  };
}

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
const GROUND_STOPS: readonly { radius: number; color: Color }[] = [
  { radius: PLAZA.radius, color: new Color(GROUND.plaza.color) },
  ...GROUND.land.radii.map((radius, i) => ({
    radius,
    color: new Color(GROUND.land.colors[i] ?? "#ffffff"),
  })),
];

function groundColor(radius: number, out: Color): Color {
  const first = GROUND_STOPS[0];
  if (!first || radius <= first.radius) return out.copy(first?.color ?? out);
  for (let i = 1; i < GROUND_STOPS.length; i += 1) {
    const from = GROUND_STOPS[i - 1];
    const to = GROUND_STOPS[i];
    if (from && to && radius <= to.radius) {
      return out
        .copy(from.color)
        .lerp(to.color, (radius - from.radius) / (to.radius - from.radius));
    }
  }
  return out.copy(GROUND_STOPS[GROUND_STOPS.length - 1]?.color ?? out);
}

/** The plinths of the houses on the ground (the walls stand this far inside the stone edge). */
const HOUSE_RECTS: readonly FootprintRect[] = WORLD_HOUSE_LIST.map((house) => ({
  x: house.position.x,
  z: house.position.z,
  yaw: degToRad(house.yawDeg),
  halfWidth: house.footprint.width / 2 + HOUSE.plinth.overhang,
  halfDepth: house.footprint.depth / 2 + HOUSE.plinth.overhang,
}));
/** Only the trees that can shade a cobble matter for the baked occlusion (the rest are far away). */
const TREE_SPOTS = [...TREES.round, ...TREES.cypress, ...TREES.pine].filter(
  (spot) => Math.hypot(spot.x, spot.z) < PLAZA.radius + AO.ground.tree.radius * (spot.scale ?? 1),
);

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

const landScratch = new Color();

/** Brightness of the stone bands around the fountain (1 between them, smooth edges). */
function bandFactor(radius: number): number {
  let factor = 1;
  for (const band of GROUND.plaza.bands) {
    const edge = 1 - smoothstep(0, band.width / 2, Math.abs(radius - band.radius));
    factor *= 1 + (band.factor - 1) * edge;
  }
  return factor;
}

/**
 * What the cobble texture does to a colour (its average colour times the material's gain, per
 * channel), when the paving material is textured; null on the untextured tiers. The land's outer
 * ring is painted brighter by the inverse of it, so that where it meets the far land (an untextured
 * mesh of the same colours) there is no seam.
 */
export function pavingTextureTint(mats: MaterialSet): Color | null {
  if (!mats.paving.map) return null;
  const { meanColor } = TEXTURES.paving;
  return new Color(meanColor).multiplyScalar(MATERIAL_GAIN.paving);
}

/** The ring colour at a radius, blended into the patchy meadow (forest, earth paths) further out. */
function paintedGround(
  x: number,
  z: number,
  jitter: number,
  shake: (x: number, z: number) => number,
  out: Color,
  texture: Color | null,
): Color {
  const radius = Math.hypot(x, z);
  groundColor(radius, out);
  const { from, to } = LAND_COLORS.patchFade;
  const blend = smoothstep(from, to, radius);
  if (blend > 0) {
    out.lerp(landColor(x, z, 0, landScratch), blend);
    if (texture) {
      out.r *= 1 + (1 / texture.r - 1) * blend;
      out.g *= 1 + (1 / texture.g - 1) * blend;
      out.b *= 1 + (1 / texture.b - 1) * blend;
    }
  }
  return out.multiplyScalar(bandFactor(radius) * (1 + (shake(x, z) * 2 - 1) * jitter));
}

function cobbleGeometry(triangles: Triangle[], texture: Color | null = null): BufferGeometry {
  const { jitter } = GROUND.plaza;
  const occlusion = memoByPosition(groundAo);
  const shake = memoByPosition(hashUnit);
  const geometry = prepare(trianglesGeometry(triangles, BELOW));
  const { tileSizeM, aspect } = surfaceUV("paving");
  applyWorldUV(geometry, tileSizeM, aspect);
  paintBy(geometry, (position, out) => {
    paintedGround(position.x, position.z, jitter, shake, out, texture);
  });
  return bakeAo(geometry, (position) => occlusion(position.x, position.z));
}

/** The cobbled disc: concentric rings round the fountain (the heaviest part of the ground build). */
export function plazaDiscGeometry(): BufferGeometry {
  const { ringCount, segments } = GROUND.plaza;
  const discRadii = Array.from({ length: ringCount + 1 }, (_, i) => (PLAZA.radius * i) / ringCount);
  return cobbleGeometry(ringTriangles(discRadii, segments));
}

/** The tinted cobble inlay (a ring and the door paths) lying just above the disc. */
export function plazaInlay(): BufferGeometry {
  return plazaInlayGeometry(memoByPosition(groundAo));
}

/**
 * The lawn around the disc, out to `LAND_RADIUS`, in a few coarse rings. `texture` is what the
 * paving texture does to a colour (`pavingTextureTint`), null without textures.
 */
export function landRingGeometry(texture: Color | null = null): BufferGeometry {
  return cobbleGeometry(
    ringTriangles([PLAZA.radius, ...GROUND.land.radii], GROUND.plaza.segments),
    texture,
  );
}

/** The geometry pieces of the ground, built one after the other by the staged world build. */
export interface GroundParts {
  disc: BufferGeometry;
  inlay: BufferGeometry;
  land: BufferGeometry;
  far: BufferGeometry;
  /** The paths to the districts (docs/adr/0019): merged with the cobbles. */
  paths: readonly BufferGeometry[];
  /** The sand beach south of the quay: merged with the far land. */
  beach: BufferGeometry;
}

/**
 * The invisible picking plane: the near land, grown to hold every walkable box of the outdoor world
 * (docs/adr/0019), and never past the quay line (a click on the water is a click on the sea).
 */
export function pickPlaneBounds(): { minX: number; maxX: number; minZ: number; maxZ: number } {
  const margin = GROUND.pickMargin;
  return {
    minX: Math.min(-LAND_RADIUS, WALK_BOUNDS.minX) - margin,
    maxX: QUAY_INNER_X + margin,
    minZ: Math.min(-LAND_RADIUS, WALK_BOUNDS.minZ) - margin,
    maxZ: Math.max(LAND_RADIUS, WALK_BOUNDS.maxZ) + margin,
  };
}

/**
 * The ground from its pieces: the cobbled plaza disc fading into the lawn (about 1.3k triangles,
 * +-6 % colour jitter per vertex), a rock quay edge along COAST_X, the far land with its rolling
 * hills underneath, and the invisible picking plane "ground-pick" (raycast target for walking; the
 * sea is not part of it). The pieces are consumed (merged and disposed).
 */
export function assembleGround(parts: GroundParts, mats: MaterialSet): Group {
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

  const pickBounds = pickPlaneBounds();
  const pick = place(
    quadGeometry(pickBounds.maxX - pickBounds.minX, pickBounds.maxZ - pickBounds.minZ),
    {
      position: {
        x: (pickBounds.minX + pickBounds.maxX) / 2,
        y: 0,
        z: (pickBounds.minZ + pickBounds.maxZ) / 2,
      },
      rotation: { x: -QUARTER_TURN, y: 0, z: 0 },
    },
  );
  // Never drawn (visible = false) but still hit by raycasts, so it costs no draw call.
  const picker = new Mesh(paint(pick, far.color), mats.flat);
  picker.name = "ground-pick";
  picker.visible = false;

  const group = new Group();
  group.name = "ground";
  group.add(
    parts.paths
      .reduce((batch, path) => batch.add(path), new MeshBatch())
      .add(parts.disc)
      .add(parts.inlay)
      .add(parts.land)
      .toMesh("plaza", mats.paving, { receive: true }),
    quayBatch.toMesh("quay", mats.rock, { receive: true }),
    new MeshBatch().add(parts.far).toMesh("land-far", mats.flat, { receive: true }),
    // The sand has a material of its own: it is tinted at night, the far land is not.
    new MeshBatch().add(parts.beach).toMesh("beach", mats.sand, { receive: true }),
    picker,
  );
  return group;
}

/** The whole ground in one call (see `assembleGround`). */
export function createGround(mats: MaterialSet): Group {
  return assembleGround(
    {
      disc: plazaDiscGeometry(),
      inlay: plazaInlay(),
      land: landRingGeometry(pavingTextureTint(mats)),
      far: farLandGeometry(),
      paths: pathGeometries(),
      beach: beachGeometry(),
    },
    mats,
  );
}
