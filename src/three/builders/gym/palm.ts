import { Color, Vector3, type BufferGeometry } from "three";

import { PALM } from "@/config/gym";
import { degToRad } from "@/lib/geometry";

import { paintBy } from "@/three/geometry/attributes";
import { mergeOrThrow } from "@/three/geometry/merge";
import { mulberry32, spread, type Random } from "@/three/geometry/rng";
import { applyWorldUV } from "@/three/geometry/uv";
import { surfaceUV } from "@/three/materials/surfaces";

import { soup, type Triangle } from "../flowers/parts";

const TAU = Math.PI * 2;
const UP = new Vector3(0, 1, 0);
const HALF = 1 / 2;

/** A palm in its own frame (its trunk's foot at the origin): the trunk and the crown of fronds. */
export interface PalmParts {
  /** The ringed trunk, with timber UV (drawn with the timber material). */
  trunk: BufferGeometry;
  /** The fronds, painted from a dark base to a light tip (drawn with the foliage material). */
  crown: BufferGeometry;
}

/** The point of the trunk's centre line at `t` (0 at the foot, 1 at the top): it leans and bends. */
function trunkCentre(t: number, lean: number): Vector3 {
  return new Vector3(lean * t * t, PALM.trunk.height * t, 0);
}

/**
 * The ringed trunk: stacked rings narrowing to the top, every other ring a little thicker, the bands
 * between them alternately light and dark. Two colours, two soups, merged into one geometry.
 */
function trunkGeometry(lean: number): BufferGeometry {
  const { rings, sides, radiusBottom, radiusTop, ringBulge, colorLight, colorDark } = PALM.trunk;
  const light: Triangle[] = [];
  const dark: Triangle[] = [];
  const ring = (index: number): Vector3[] => {
    const t = index / rings;
    const centre = trunkCentre(t, lean);
    const radius =
      radiusBottom + (radiusTop - radiusBottom) * t + (index % 2 === 1 ? ringBulge : 0);
    return Array.from({ length: sides }, (_, j) => {
      const angle = (j / sides) * TAU;
      return new Vector3(
        centre.x + Math.cos(angle) * radius,
        centre.y,
        centre.z + Math.sin(angle) * radius,
      );
    });
  };
  for (let i = 0; i < rings; i += 1) {
    const foot = ring(i);
    const head = ring(i + 1);
    const band = i % 2 === 0 ? light : dark;
    for (let j = 0; j < sides; j += 1) {
      const next = (j + 1) % sides;
      const [f0, f1, h0, h1] = [foot[j], foot[next], head[j], head[next]];
      if (!f0 || !f1 || !h0 || !h1) continue;
      band.push([f0, h1, f1], [f0, h0, h1]);
    }
  }
  const trunk = mergeOrThrow([soup(light, colorLight), soup(dark, colorDark)], "palm trunk");
  const { tileSizeM, aspect } = surfaceUV("timber");
  return applyWorldUV(trunk, tileSizeM, aspect);
}

/**
 * One frond: a rib that rises out of the crown and droops, with a half either side folded down off
 * it, widest a third of the way out and a point at the tip. Each triangle is added facing up and
 * again facing down (the foliage material is one-sided).
 */
function frondTriangles(random: Random, index: number, top: Vector3): Triangle[] {
  const f = PALM.fronds;
  const phi = (index / f.count) * TAU + spread(random, degToRad(f.spreadJitterDeg));
  const length = f.length + spread(random, f.lengthVariation);
  const along = new Vector3(Math.cos(phi), 0, Math.sin(phi));
  const side = new Vector3(-Math.sin(phi), 0, Math.cos(phi));
  const fold = degToRad(f.foldDeg);
  const rise = degToRad(f.riseDeg);
  const droop = degToRad(f.droopDeg);
  const step = length / f.segments;

  const rib: Vector3[] = [top.clone()];
  for (let k = 0; k < f.segments; k += 1) {
    const s = (k + HALF) / f.segments;
    const angle = rise - (rise + droop) * Math.pow(s, f.bendExponent);
    const last = rib[rib.length - 1] ?? top;
    rib.push(
      last
        .clone()
        .addScaledVector(along, Math.cos(angle) * step)
        .addScaledVector(UP, Math.sin(angle) * step),
    );
  }
  const halves = rib.map((point, k) => {
    const s = k / f.segments;
    const half = (f.width / 2) * Math.sin(Math.PI * Math.pow(s, f.widthExponent));
    const across = side.clone().multiplyScalar(half * Math.cos(fold));
    const down = UP.clone().multiplyScalar(-half * Math.sin(fold));
    return {
      rib: point,
      left: point.clone().add(across).add(down),
      right: point.clone().sub(across).add(down),
    };
  });
  const triangles: Triangle[] = [];
  for (let k = 0; k < f.segments; k += 1) {
    const a = halves[k];
    const b = halves[k + 1];
    if (!a || !b) continue;
    const up: Triangle[] = [
      [a.rib, b.left, b.rib],
      [a.rib, a.left, b.left],
      [a.rib, b.rib, b.right],
      [a.rib, b.right, a.right],
    ];
    for (const [p, q, r] of up) triangles.push([p, q, r], [p, r, q]);
  }
  return triangles;
}

const base = new Color();
const tip = new Color();

/** The crown: the fronds round the top of the trunk, dark at their base and light at their tips. */
function crownGeometry(random: Random, top: Vector3): BufferGeometry {
  const f = PALM.fronds;
  const triangles = Array.from({ length: f.count }, (_, i) =>
    frondTriangles(random, i, top),
  ).flat();
  base.set(f.colorBase);
  tip.set(f.colorTip);
  return paintBy(soup(triangles, "#ffffff"), (position, out) => {
    const t = Math.min(1, position.distanceTo(top) / f.length);
    out.lerpColors(base, tip, t);
  });
}

/**
 * A palm grown from a seed (the same seed always gives the same palm): a leaning, bending, ringed
 * trunk and a crown of drooping fronds, in its own frame with the trunk's foot at the origin and the
 * lean towards +x. A few hundred triangles.
 */
export function palmParts(seed: number): PalmParts {
  const random = mulberry32(seed);
  const lean = PALM.trunk.lean + spread(random, PALM.trunk.leanVariation);
  const top = trunkCentre(1, lean);
  return { trunk: trunkGeometry(lean), crown: crownGeometry(random, top) };
}
