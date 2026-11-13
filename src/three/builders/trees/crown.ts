import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  IcosahedronGeometry,
  Matrix4,
  Vector3,
} from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";

import { CROWN } from "@/config/props";
import { degToRad } from "@/lib/geometry";

import { paintBy, prepare } from "@/three/geometry/attributes";
import { mergeOrThrow } from "@/three/geometry/merge";
import { between, type Random } from "@/three/geometry/rng";

import { roseLeaf } from "../flowers/rose";

/**
 * Natural tree crowns (stage 11 revision, docs/adr/0017): smooth, softly lumpy masses instead of
 * faceted balls, with leaves scattered over their surface so the outline breaks up like real
 * foliage, and pine tiers as drooping skirts with a wavy hem. Pure geometry with the merged parts'
 * attributes.
 */

const TAU = Math.PI * 2;
const AXES = 3;

/** Smooth, seeded noise on the unit sphere: a few crossed sine waves (cheap and seamless). */
function lumpNoise(direction: Vector3, phases: readonly number[]): number {
  const { waves } = CROWN.noise;
  let sum = 0;
  waves.forEach((wave, index) => {
    const phase = phases[index] ?? 0;
    sum +=
      Math.sin(direction.x * wave.frequency + phase) *
      Math.sin(direction.y * wave.frequency + phase * AXES) *
      Math.sin(direction.z * wave.frequency - phase) *
      wave.weight;
  });
  return sum;
}

/**
 * A smooth, lumpy blob: an icosphere welded so its vertices are shared, pushed in and out along
 * their direction by smooth noise, with smooth normals (`stretchY` makes it taller, before the
 * normals). Coloured from `dark` at `low` to `light` at `high` (heights), darker in its hollows.
 */
export function smoothBlob(
  radius: number,
  detail: number,
  random: Random,
  colors: { dark: string; light: string; low: number; high: number },
  center: Vector3,
  stretchY = 1,
): BufferGeometry {
  const sphere = new IcosahedronGeometry(radius, detail);
  sphere.deleteAttribute("normal");
  sphere.deleteAttribute("uv");
  const welded = mergeVertices(sphere);
  sphere.dispose();
  const phases = CROWN.noise.waves.map(() => random() * TAU);
  const position = welded.getAttribute("position");
  const direction = new Vector3();
  for (let i = 0; i < position.count; i += 1) {
    direction.fromBufferAttribute(position, i).normalize();
    const r = radius * (1 + CROWN.noise.amount * lumpNoise(direction, phases));
    position.setXYZ(
      i,
      center.x + direction.x * r,
      center.y + direction.y * r * stretchY,
      center.z + direction.z * r,
    );
  }
  welded.computeVertexNormals();
  const dark = new Color(colors.dark);
  const light = new Color(colors.light);
  const prepared = prepare(welded);
  const hollow = CROWN.hollowDarkening;
  return paintBy(prepared, (point, out) => {
    const height = Math.min(1, Math.max(0, (point.y - colors.low) / (colors.high - colors.low)));
    const reach =
      Math.hypot(point.x - center.x, (point.y - center.y) / stretchY, point.z - center.z) / radius -
      1;
    out.lerpColors(dark, light, height).multiplyScalar(1 - hollow * Math.max(0, -reach) * AXES);
  });
}

/**
 * Leaves over the surface of a crown's blobs, each turned out from its blob, tilted at random and
 * lighter or darker: they break up the outline and catch the light like a leafy canopy.
 */
export function crownLeaves(
  blobs: readonly { center: Vector3; radius: number }[],
  count: number,
  scale: number,
  random: Random,
): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const out = new Vector3();
  const at = new Vector3();
  const matrix = new Matrix4();
  const { leafReach, leafPitchDeg } = CROWN;
  for (let i = 0; i < count; i += 1) {
    const blob = blobs[i % blobs.length];
    if (blob === undefined) break;
    // A direction on the upper two thirds of the blob (few leaves face the ground).
    const yaw = random() * TAU;
    const up = between(random, CROWN.leafFromY, 1);
    const level = Math.sqrt(Math.max(0, 1 - up * up));
    out.set(Math.cos(yaw) * level, up, Math.sin(yaw) * level);
    at.copy(out)
      .multiplyScalar(blob.radius * between(random, leafReach.min, leafReach.max))
      .add(blob.center);
    const leaf = roseLeaf(
      scale * between(random, CROWN.leafScaleJitter.min, CROWN.leafScaleJitter.max),
      "square",
    );
    // Lying along +z: tilted, then turned to face out of the blob.
    leaf.applyMatrix4(
      matrix.makeRotationX(-degToRad(between(random, leafPitchDeg.min, leafPitchDeg.max))),
    );
    leaf.applyMatrix4(matrix.makeRotationY(Math.atan2(out.x, out.z)));
    leaf.translate(at.x, at.y, at.z);
    parts.push(leaf);
  }
  return mergeOrThrow(parts, "crown leaves");
}

/**
 * One tier of a pine: a drooping skirt (a cone whose rim sags below its base and waves in and out),
 * smooth, `segments` round, with a dark underside and lighter tips.
 */
export function pineSkirt(
  radius: number,
  height: number,
  baseY: number,
  segments: number,
  random: Random,
  colors: { dark: string; light: string },
): BufferGeometry {
  const { sag, wave, waves } = CROWN.pine;
  const positions: number[] = [];
  const index: number[] = [];
  const phase = random() * TAU;
  // The tip, then one ring at the rim; the rim waves in and out and sags.
  positions.push(0, baseY + height, 0);
  for (let i = 0; i < segments; i += 1) {
    const angle = (i / segments) * TAU;
    const r = radius * (1 + wave * Math.sin(angle * waves + phase));
    positions.push(
      Math.cos(angle) * r,
      baseY - sag * radius * (1 + Math.cos(angle * waves + phase) / 2),
      Math.sin(angle) * r,
    );
  }
  for (let i = 0; i < segments; i += 1) {
    const a = 1 + i;
    const b = 1 + ((i + 1) % segments);
    index.push(0, b, a);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, AXES));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const dark = new Color(colors.dark);
  const light = new Color(colors.light);
  return paintBy(prepare(geometry), (point, outColor) =>
    outColor.lerpColors(dark, light, Math.min(1, Math.max(0, (point.y - baseY) / height))),
  );
}
