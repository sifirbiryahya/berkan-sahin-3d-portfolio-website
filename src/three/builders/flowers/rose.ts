import { BufferGeometry, Color, Float32BufferAttribute, Matrix4, Quaternion, Vector3 } from "three";

import {
  ROSE,
  ROSE_BUSH_SHAPE,
  ROSE_LEAF,
  SMALL_FLOWER,
  type BloomDetail,
  type PetalRing,
  type RoseDetail,
} from "@/config/flowers";
import { degToRad } from "@/lib/geometry";

import { paint, prepare } from "@/three/geometry/attributes";
import { mergeOrThrow } from "@/three/geometry/merge";
import { between, mulberry32, spread, type Random } from "@/three/geometry/rng";
import { cylinderGeometry, flipWinding } from "@/three/geometry/shapes";

/**
 * Roses built petal by petal (stage 11 revision, docs/adr/0017): every petal is a small curved
 * grid, cupped across and curling out towards its tip, with smooth normals and a colour that
 * deepens towards the heart. The petals turn round the axis by the golden angle, ring by ring, so
 * they overlap like a real rose's. Leaves are folded, drooping leaflets on a stalk; stems lean out
 * from the foot of the bush. Everything is pure geometry with the merged parts' attributes
 * (`prepare`), painted with vertex colours, standing on y = 0 and opening along +y.
 */

const HALF = 2;
const CUBE = 3;
/** The heart of a small flower: its top radius (share of its foot) and its sides. */
const HEART_TOP = 0.8;
const HEART_SEGMENTS = 6;
/** Sub-steps per petal row when the curling centre line is traced. */
const TRACE_STEPS = 6;
const UP = new Vector3(0, 1, 0);
/** Twice the squared area below which a triangle counts as collapsed (square metres squared). */
const MIN_AREA_SQ = 1e-14;
/** The middle of a step (a sub-step's midpoint, a random value's centre). */
const MIDPOINT = 0.5;
const QUARTER_TURN_DEG = 90;

type PointAt = (s: number, t: number, out: Vector3) => void;
type ShadeAt = (s: number, t: number) => number;

/**
 * A grid surface: `across` columns over s in [-1, 1], `along` rows over t in [0, 1]. Normals are
 * smooth (computed on the shared vertices before the grid is made mergeable).
 */
function surface(
  across: number,
  along: number,
  pointAt: PointAt,
  shadeAt: ShadeAt,
  color: Color,
): BufferGeometry {
  const columns = Math.max(1, across);
  const rows = Math.max(1, along);
  const positions: number[] = [];
  const colors: number[] = [];
  const point = new Vector3();
  for (let row = 0; row <= rows; row += 1) {
    const t = row / rows;
    for (let column = 0; column <= columns; column += 1) {
      const s = (column / columns) * HALF - 1;
      pointAt(s, t, point);
      positions.push(point.x, point.y, point.z);
      const shade = shadeAt(s, t);
      colors.push(color.r * shade, color.g * shade, color.b * shade);
    }
  }
  const index: number[] = [];
  const stride = columns + 1;
  // A petal or a leaflet comes to a point at its ends: the triangles of a collapsed row have no
  // area and are left out.
  const ab = new Vector3();
  const ac = new Vector3();
  const corner = (i: number, out: Vector3) =>
    out.set(positions[i * CUBE] ?? 0, positions[i * CUBE + 1] ?? 0, positions[i * CUBE + 2] ?? 0);
  const origin = new Vector3();
  const keep = (a: number, b: number, c: number) => {
    corner(a, origin);
    corner(b, ab).sub(origin);
    corner(c, ac).sub(origin);
    if (ab.cross(ac).lengthSq() > MIN_AREA_SQ) index.push(a, b, c);
  };
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const a = row * stride + column;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      keep(a, c, b);
      keep(b, c, d);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, CUBE));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, CUBE));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return prepare(geometry);
}

/** Half width of a petal at t: narrow at the foot, broad and rounded at the tip. */
function petalHalfWidth(t: number, width: number): number {
  const { footExponent, tipNarrowing } = ROSE.petalShape;
  return (width / HALF) * t ** footExponent * (1 - tipNarrowing * t ** CUBE);
}

/**
 * One petal of a ring, turned `angle` round the axis: its centre line leaves the foot tilted
 * `open` from upright and bends further out by `curl` towards the tip; across, its edges cup in
 * towards the heart. `radius` scales the ring's shares.
 */
function petal(
  ring: PetalRing,
  angle: number,
  radius: number,
  open: number,
  across: number,
  along: number,
  color: Color,
): BufferGeometry {
  const curl = degToRad(ring.curlDeg);
  const length = ring.length * radius;
  // The centre line (radial distance, height, tilt) at every row, traced in small steps.
  const rows = Math.max(1, along);
  const line: { rho: number; h: number; tilt: number }[] = [];
  let rho = ring.foot * radius;
  let h = 0;
  for (let row = 0; row <= rows; row += 1) {
    const t = row / rows;
    line.push({ rho, h, tilt: open + curl * t * t });
    if (row === rows) break;
    for (let step = 0; step < TRACE_STEPS; step += 1) {
      const mid = (row + (step + MIDPOINT) / TRACE_STEPS) / rows;
      const tilt = open + curl * mid * mid;
      const ds = length / rows / TRACE_STEPS;
      rho += Math.sin(tilt) * ds;
      h += Math.cos(tilt) * ds;
    }
  }
  const radial = new Vector3(Math.cos(angle), 0, Math.sin(angle));
  const side = new Vector3(-Math.sin(angle), 0, Math.cos(angle));
  const [footShade, tipShade] = ring.shade;
  return surface(
    across,
    along,
    (s, t, out) => {
      const row = Math.round(t * rows);
      const at = line[row] ?? line[line.length - 1] ?? { rho: 0, h: 0, tilt: open };
      const half = petalHalfWidth(t, ring.width * radius);
      // Inward normal of the centre line in its radial plane: towards the axis and up.
      const inward = ring.cup * half * s * s;
      out
        .copy(radial)
        .multiplyScalar(at.rho - Math.cos(at.tilt) * inward)
        .addScaledVector(side, s * half);
      out.y = at.h + Math.sin(at.tilt) * inward;
    },
    (s, t) =>
      (footShade + (tipShade - footShade) * t ** (HALF / CUBE)) * (1 - ROSE.edgeDarkening * s * s),
    color,
  );
}

export interface BloomOptions {
  radius: number;
  color: string;
  detail: BloomDetail;
  /** A closed bud (the inner rings only) instead of an open bloom. */
  bud?: boolean;
  /** Turns the whole spiral (blooms of one bush do not all start at the same petal). */
  phase?: number;
  /**
   * Both faces of every petal, for a mesh whose material draws one side only (the window boxes go
   * into a house's walls): twice the triangles.
   */
  twoSided?: boolean;
}

/** One rose: its petal rings round the axis, opening along +y from the origin. */
export function roseBloom(options: BloomOptions): BufferGeometry {
  const { detail, bud = false, phase = 0, twoSided = false } = options;
  const spec = ROSE.detail[detail];
  const color = new Color(options.color);
  const radius = options.radius * (bud ? ROSE.bud.scale : 1);
  const rings = bud ? ROSE.rings.slice(0, ROSE.bud.rings) : ROSE.rings;
  const golden = degToRad(ROSE.goldenAngleDeg);
  const parts: BufferGeometry[] = [];
  let index = 0;
  rings.forEach((ring, ringIndex) => {
    const count = Math.min(ring.count, spec.ringCounts[ringIndex] ?? ring.count);
    const open = degToRad(Math.max(0, ring.openDeg - (bud ? ROSE.bud.closeDeg : 0)));
    for (let i = 0; i < count; i += 1) {
      parts.push(petal(ring, phase + index * golden, radius, open, spec.across, spec.along, color));
      index += 1;
    }
  });
  if (twoSided) {
    for (const part of [...parts]) parts.push(flipWinding(part.clone()));
  }
  return mergeOrThrow(parts, "rose bloom");
}

/**
 * Triangles of one bloom (or bud) at a detail, at most: what the budgets are written against (the
 * collapsed ones at the petals' feet are left out of the mesh).
 */
export function roseBloomTriangles(detail: BloomDetail, bud = false): number {
  const spec = ROSE.detail[detail];
  const rings = bud ? ROSE.rings.slice(0, ROSE.bud.rings) : ROSE.rings;
  const petals = rings.reduce(
    (sum, ring, i) => sum + Math.min(ring.count, spec.ringCounts[i] ?? ring.count),
    0,
  );
  return petals * spec.across * spec.along * HALF;
}

/**
 * One leaflet lying along +z from the origin: folded up along its midrib, drooping towards its
 * tip, dark at the foot and lighter towards the tip and the edges.
 */
function leaflet(length: number, width: number, detail: RoseDetail, color: Color): BufferGeometry {
  const spec = ROSE.detail[detail];
  return surface(
    spec.leafAcross * HALF,
    spec.leafAlong,
    (s, t, out) => {
      const half = (width / HALF) * Math.sin(Math.PI * t) ** (HALF / CUBE);
      const z = t * length;
      out.set(s * half, Math.abs(s) * half * ROSE_LEAF.fold - ROSE_LEAF.droop * z * z, z);
    },
    (s, t) => ROSE_LEAF.shade.foot + ROSE_LEAF.shade.gain * Math.max(t, Math.abs(s)),
    color,
  );
}

const leafDark = new Color();

/** A compound leaf along +z from the origin: pairs of leaflets and one at the tip. */
export function roseLeaf(scale: number, detail: RoseDetail): BufferGeometry {
  leafDark.set(ROSE_LEAF.colors.dark).lerp(new Color(ROSE_LEAF.colors.light), ROSE_LEAF.colors.mix);
  const { length, width, pairs, pairScale, step, spreadDeg } = ROSE_LEAF;
  const parts: BufferGeometry[] = [];
  // The square keeps one leaflet a leaf; the room the full compound leaf.
  const pairCount = detail === "room" ? pairs : 0;
  const tip = leaflet(length * scale, width * scale, detail, leafDark);
  tip.translate(0, 0, pairCount * step * scale);
  parts.push(tip);
  const matrix = new Matrix4();
  for (let pair = 0; pair < pairCount; pair += 1) {
    for (const side of [-1, 1]) {
      const piece = leaflet(
        length * scale * pairScale,
        width * scale * pairScale,
        detail,
        leafDark,
      );
      matrix.makeRotationY(side * degToRad(spreadDeg));
      piece.applyMatrix4(matrix);
      piece.translate(0, 0, pair * step * scale);
      parts.push(piece);
    }
  }
  return mergeOrThrow(parts, "rose leaf");
}

/** Five green sepals folded back under a bloom (room detail). */
function sepals(radius: number): BufferGeometry {
  const color = new Color(ROSE_LEAF.colors.dark);
  const { count, length, width, droopDeg } = ROSE.sepals;
  const parts: BufferGeometry[] = [];
  const matrix = new Matrix4();
  const tilt = new Matrix4();
  for (let i = 0; i < count; i += 1) {
    const piece = leaflet(length * radius, width * radius, "square", color);
    // Out from the foot of the bloom, bent down below level.
    tilt.makeRotationX(degToRad(QUARTER_TURN_DEG - droopDeg));
    matrix.makeRotationY((i / count) * Math.PI * HALF);
    piece.applyMatrix4(tilt).applyMatrix4(matrix);
    parts.push(piece);
  }
  return mergeOrThrow(parts, "rose sepals");
}

export interface RoseBushParts {
  /** Stems and leaves (the foliage material). */
  leaves: BufferGeometry[];
  /** The blooms and buds (the petal material). */
  blossoms: BufferGeometry[];
}

const quaternion = new Quaternion();
const transform = new Matrix4();
const scaling = new Vector3();
const offset = new Vector3();

/** Moves a part standing on y = 0 to `at`, its +y turned to `axis`. */
function standAt(part: BufferGeometry, at: Vector3, axis: Vector3): BufferGeometry {
  quaternion.setFromUnitVectors(UP, axis);
  transform.compose(at, quaternion, scaling.set(1, 1, 1));
  return part.applyMatrix4(transform);
}

/** Moves a part lying along +z to `at`, turned by `yaw` and tilted up by `pitch`. */
function layAt(part: BufferGeometry, at: Vector3, yaw: number, pitch: number): BufferGeometry {
  transform.makeRotationX(-pitch);
  part.applyMatrix4(transform);
  transform.makeRotationY(yaw);
  part.applyMatrix4(transform);
  return part.translate(at.x, at.y, at.z);
}

function stemDirection(random: Random, yaw: number): Vector3 {
  const lean = degToRad(between(random, ROSE_BUSH_SHAPE.leanDeg.min, ROSE_BUSH_SHAPE.leanDeg.max));
  return new Vector3(
    Math.sin(lean) * Math.cos(yaw),
    Math.cos(lean),
    Math.sin(lean) * Math.sin(yaw),
  );
}

/**
 * A rose bush standing on y = 0: stems leaning out from the foot, each ending in a bloom or a bud
 * of `bloom`'s colour (white, for instanced bushes that are tinted per instance), leaves along the
 * stems and a low ring of leaves round the foot. `scale` sizes the whole bush; `stems` overrides
 * the detail's own stem count (a fuller bush).
 */
export function roseBushParts(
  seed: number,
  bloom: string,
  detail: RoseDetail,
  scale = 1,
  stems?: number,
): RoseBushParts {
  const random = mulberry32(seed);
  const shape = ROSE_BUSH_SHAPE;
  const golden = degToRad(ROSE.goldenAngleDeg);
  const stemColor = new Color(shape.stemColor);
  const leaves: BufferGeometry[] = [];
  const blossoms: BufferGeometry[] = [];
  const start = random() * Math.PI * HALF;

  for (let stem = 0; stem < (stems ?? shape.stems[detail]); stem += 1) {
    const yaw = start + stem * golden;
    const axis = stemDirection(random, yaw);
    const height = between(random, shape.height.min, shape.height.max) * scale;
    const stalk = cylinderGeometry(
      shape.stemRadius * scale,
      shape.stemRadius * scale,
      height,
      shape.stemSegments,
      true,
    );
    paint(stalk, stemColor);
    leaves.push(standAt(stalk, offset.set(0, 0, 0), axis));

    const top = axis.clone().multiplyScalar(height);
    const bud = random() < shape.budShare;
    const radius = between(random, shape.bloomRadius.min, shape.bloomRadius.max) * scale;
    const flower = roseBloom({ radius, color: bloom, detail, bud, phase: random() * golden });
    blossoms.push(standAt(flower, top, axis));
    if (detail === "room") leaves.push(standAt(sepals(radius), top, axis));

    const { perStem, from, to } = shape.leaves;
    for (let leaf = 0; leaf < perStem[detail]; leaf += 1) {
      const along = from + ((to - from) * (leaf + random() * MIDPOINT)) / perStem[detail];
      const at = axis.clone().multiplyScalar(height * along);
      const side =
        (leaf % HALF === 0 ? 1 : -1) *
        between(random, shape.leaves.turn.min, shape.leaves.turn.max);
      // Out from the stem, to alternating sides (+z turned to `yaw` round the axis, like the others).
      const leafYaw = Math.PI / HALF - yaw + side;
      leaves.push(
        layAt(
          roseLeaf(scale, detail),
          at,
          leafYaw,
          between(random, shape.leaves.pitch.min, shape.leaves.pitch.max),
        ),
      );
    }
  }

  const { canopy } = shape;
  const crown = shape.height.max * scale;
  for (let i = 0; i < canopy[detail]; i += 1) {
    // A point inside an upright ellipsoid round the stems (denser towards the middle).
    const yaw = random() * Math.PI * HALF;
    const reach = canopy.radius * scale * Math.sqrt(random());
    const along = canopy.from + (canopy.to - canopy.from) * random();
    const at = new Vector3(Math.cos(yaw) * reach, crown * along, Math.sin(yaw) * reach);
    leaves.push(
      layAt(
        roseLeaf(scale, detail),
        at,
        Math.PI / HALF - yaw + spread(random, MIDPOINT),
        between(random, canopy.pitch.min, canopy.pitch.max),
      ),
    );
  }

  const { baseLeaves } = shape;
  for (let i = 0; i < baseLeaves[detail]; i += 1) {
    const yaw = start + i * golden + spread(random, baseLeaves.turnJitter);
    const at = new Vector3(
      Math.cos(yaw) * baseLeaves.radius * scale,
      baseLeaves.height * scale * (MIDPOINT + random()),
      Math.sin(yaw) * baseLeaves.radius * scale,
    );
    // The leaf points out and away from the bush (+z turned to `yaw` round the axis).
    leaves.push(
      layAt(
        roseLeaf(scale * baseLeaves.scale, detail),
        at,
        Math.PI / HALF - yaw,
        between(random, baseLeaves.pitch.min, baseLeaves.pitch.max),
      ),
    );
  }
  return { leaves, blossoms };
}

/** A ring of flat petals round an open heart (the small flowers, a sunflower's head). */
export interface PetalRingSpec {
  count: number;
  /** Where the petals start (the heart's edge), their length and width: shares of the radius. */
  inner: number;
  length: number;
  width: number;
  /** Petals rise this many degrees from flat, and cup across by this share of their half width. */
  liftDeg: number;
  cup: number;
}

/** A ring of petals round the +y axis, rising a little from flat, brighter towards the tips. */
export function petalRing(spec: PetalRingSpec, radius: number, color: string): BufferGeometry {
  const petalColor = new Color(color);
  const lift = degToRad(spec.liftDeg);
  const { shape, shade } = SMALL_FLOWER;
  const parts: BufferGeometry[] = [];
  for (let i = 0; i < spec.count; i += 1) {
    const angle = (i / spec.count) * Math.PI * HALF;
    const radial = new Vector3(Math.cos(angle), 0, Math.sin(angle));
    const side = new Vector3(-Math.sin(angle), 0, Math.cos(angle));
    parts.push(
      surface(
        HALF,
        HALF,
        (s, t, out) => {
          const reach = (spec.inner + t * spec.length) * radius;
          const half =
            (spec.width * radius * Math.sin(Math.PI * Math.min(shape.tip, shape.foot + t))) / HALF;
          out
            .copy(radial)
            .multiplyScalar(reach * Math.cos(lift))
            .addScaledVector(side, s * half);
          out.y = reach * Math.sin(lift) + spec.cup * half * s * s;
        },
        (_, t) => shade.foot + shade.gain * t,
        petalColor,
      ),
    );
  }
  return mergeOrThrow(parts, "petal ring");
}

/** The golden heart of a small flower: a low disc, standing on y = 0. */
export function flowerHeart(radius: number): BufferGeometry {
  const { heart, heartColor } = SMALL_FLOWER;
  const middle = cylinderGeometry(
    heart * radius * HEART_TOP,
    heart * radius,
    heart * radius * MIDPOINT,
    HEART_SEGMENTS,
  );
  return paint(middle, heartColor);
}

/**
 * The five petals of a small open flower (the flowers in the grass), opening along +y from the
 * origin, round where its heart (`flowerHeart`) goes.
 */
export function smallFlower(radius: number, color: string): BufferGeometry {
  return petalRing({ ...SMALL_FLOWER, inner: SMALL_FLOWER.heart }, radius, color);
}
