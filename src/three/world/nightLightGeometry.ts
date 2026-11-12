import { BufferAttribute, BufferGeometry, PlaneGeometry } from "three";

import { ALL_LANTERNS, BUSHES, FLOWER_BUSHES, TREES, type PropSpot } from "@/config/props";
import { NIGHT_LIGHTS } from "@/config/timeOfDay";

import { paint, prepare } from "@/three/geometry/attributes";
import { mergeOrThrow } from "@/three/geometry/merge";
import { between, mulberry32 } from "@/three/geometry/rng";

const QUARTER_TURN = Math.PI / 2;
const FULL_TURN = Math.PI * 2;
/** The pools ignore vertex colours; white keeps the parts uniform. */
const POOL_VERTEX_COLOR = "#ffffff";
/** Components of a position. */
const XYZ = 3;

/**
 * The night effects as plain geometry (no scene, no material): one merged set of flat quads for
 * the light pools under the lanterns, and a point cloud of fireflies round the plants.
 */

/** One flat quad per lantern, lying on the ground round its foot (uv 0..1 across the quad). */
export function lanternPoolGeometry(lanterns: readonly PropSpot[] = ALL_LANTERNS): BufferGeometry {
  const { radius, lift } = NIGHT_LIGHTS.pool;
  const quads = lanterns.map((spot) => {
    const plane = new PlaneGeometry(radius * 2, radius * 2);
    plane.rotateX(-QUARTER_TURN);
    plane.translate(spot.x, lift, spot.z);
    // The standard part attributes, so the parts merge (the shader reads only position and uv).
    return paint(prepare(plane), POOL_VERTEX_COLOR);
  });
  const merged = mergeOrThrow(quads, "lantern pools");
  for (const quad of quads) quad.dispose();
  return merged;
}

/** The plants fireflies gather round: the hedge, the flower bushes and the frame trees. */
function fireflyPlants(): PropSpot[] {
  return [...BUSHES, ...FLOWER_BUSHES, ...TREES.round, ...TREES.cypress];
}

export interface Firefly {
  x: number;
  y: number;
  z: number;
  /** Phase of its drift and blink (radians). */
  phase: number;
}

/** Where `count` fireflies hover: round random plants, repeatable from the seed. */
export function fireflyPlacements(
  count: number,
  seed: number = NIGHT_LIGHTS.fireflies.seed,
): Firefly[] {
  const plants = fireflyPlants();
  if (plants.length === 0) return [];
  const random = mulberry32(seed);
  const { height, spreadM } = NIGHT_LIGHTS.fireflies;
  return Array.from({ length: count }, () => {
    const plant = plants[Math.floor(random() * plants.length)] ?? plants[0];
    const angle = random() * FULL_TURN;
    const distance = random() * spreadM;
    return {
      x: (plant?.x ?? 0) + Math.cos(angle) * distance,
      y: between(random, height.min, height.max),
      z: (plant?.z ?? 0) + Math.sin(angle) * distance,
      phase: random() * FULL_TURN,
    };
  });
}

/** The fireflies as a point cloud: `position` and `aPhase`. */
export function fireflyGeometry(fireflies: readonly Firefly[]): BufferGeometry {
  const positions = new Float32Array(fireflies.length * XYZ);
  const phases = new Float32Array(fireflies.length);
  fireflies.forEach((firefly, i) => {
    positions.set([firefly.x, firefly.y, firefly.z], i * XYZ);
    phases[i] = firefly.phase;
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(positions, XYZ));
  geometry.setAttribute("aPhase", new BufferAttribute(phases, 1));
  geometry.computeBoundingSphere();
  return geometry;
}

export const POOL_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/** A soft warm disc, brightest at the lantern's foot, added on top of the cobbles. */
export const POOL_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uStrength;
  varying vec2 vUv;
  void main() {
    float d = length(vUv - 0.5) * 2.0;
    float glow = 1.0 - smoothstep(0.0, 1.0, d);
    gl_FragColor = vec4(uColor * glow * glow * uStrength, 1.0);
    #include <colorspace_fragment>
  }
`;

export const FIREFLY_VERTEX = /* glsl */ `
  uniform float uTime;
  uniform float uSize;
  uniform float uMaxSize;
  uniform float uDrift;
  uniform float uDriftSpeed;
  uniform float uBlinkSpeed;
  attribute float aPhase;
  varying float vBlink;
  void main() {
    float t = uTime * uDriftSpeed;
    vec3 drift = vec3(
      sin(t + aPhase),
      0.5 * sin(t * 1.3 + aPhase * 2.1),
      cos(t * 0.8 + aPhase * 1.7)
    );
    vec4 view = modelViewMatrix * vec4(position + drift * uDrift, 1.0);
    gl_Position = projectionMatrix * view;
    // Clamped: a firefly close to (or behind) a camera must never become a screen-sized sprite.
    gl_PointSize = clamp(uSize / max(-view.z, 1.0), 1.0, uMaxSize);
    vBlink = 0.55 + 0.45 * sin(uTime * uBlinkSpeed + aPhase * 3.0);
  }
`;

export const FIREFLY_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uStrength;
  varying float vBlink;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float glow = 1.0 - smoothstep(0.0, 0.5, d);
    gl_FragColor = vec4(uColor * glow * vBlink * uStrength, 1.0);
    #include <colorspace_fragment>
  }
`;
