import { AdditiveBlending, Color, ShaderMaterial } from "three";

import { NIGHT_POOLS } from "@/config/nightPools";

/**
 * The shared material of the night light pools (stage 15F): a soft warm disc with a feathered
 * clip box, added on top of the ground. Additive, no depth write, not fogged, not tone mapped (the
 * same pattern as the square's lantern pools in `NightLights`). Per instance: the matrix (place and
 * size), `instanceColor.r` (the pool's strength) and `aClip` (minX, minZ, maxX, maxZ of the box the
 * pool may not leave).
 */

export const POOL_VERTEX = /* glsl */ `
  attribute vec4 aClip;
  varying vec2 vUv;
  varying vec2 vGround;
  varying vec4 vClip;
  varying float vStrength;
  varying float vPhase;
  void main() {
    vUv = uv;
    vec4 local = vec4(position, 1.0);
    vStrength = 1.0;
    vPhase = 0.0;
    #ifdef USE_INSTANCING
      local = instanceMatrix * local;
      vPhase = instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 1.3;
    #endif
    #ifdef USE_INSTANCING_COLOR
      vStrength = instanceColor.r;
    #endif
    vec4 world = modelMatrix * local;
    vGround = world.xz;
    vClip = aClip;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

/** A soft amber disc, brightest in the middle, faded out where it meets the edge of its clip box. */
export const POOL_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uStrength;
  uniform float uPower;
  uniform float uFeather;
  uniform float uFlicker;
  uniform float uFlickerSpeed;
  uniform float uTime;
  varying vec2 vUv;
  varying vec2 vGround;
  varying vec4 vClip;
  varying float vStrength;
  varying float vPhase;
  void main() {
    float d = length(vUv - 0.5) * 2.0;
    float glow = pow(1.0 - smoothstep(0.0, 1.0, d), uPower);
    float inX = smoothstep(vClip.x, vClip.x + uFeather, vGround.x)
      * (1.0 - smoothstep(vClip.z - uFeather, vClip.z, vGround.x));
    float inZ = smoothstep(vClip.y, vClip.y + uFeather, vGround.y)
      * (1.0 - smoothstep(vClip.w - uFeather, vClip.w, vGround.y));
    float flicker = 1.0 + uFlicker * sin(uTime * uFlickerSpeed + vPhase);
    gl_FragColor = vec4(uColor * glow * inX * inZ * vStrength * uStrength * flicker, 1.0);
    #include <colorspace_fragment>
  }
`;

/** The pool material: hidden (not drawn at all) until the night brings it. */
export function createNightPoolMaterial(): ShaderMaterial {
  const { color, falloffPower, clipFeatherM, flicker, depthOffset } = NIGHT_POOLS;
  const material = new ShaderMaterial({
    name: "night-pool",
    vertexShader: POOL_VERTEX,
    fragmentShader: POOL_FRAGMENT,
    uniforms: {
      uColor: { value: new Color(color) },
      uStrength: { value: 0 },
      uPower: { value: falloffPower },
      uFeather: { value: clipFeatherM },
      uFlicker: { value: 0 },
      uFlickerSpeed: { value: flicker.speedRadS },
      uTime: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    fog: false,
    polygonOffset: true,
    polygonOffsetFactor: depthOffset,
    polygonOffsetUnits: depthOffset,
  });
  material.visible = false;
  return material;
}

/** What the time of day gives the pools each frame. */
export interface NightPoolState {
  /** The time of day's share of night (0 by day). */
  night: number;
  /** Seconds on the flicker's clock (it stops under reduced motion). */
  time: number;
  /** Whether the flicker moves at all (false under reduced motion). */
  flicker: boolean;
}

/**
 * Fade the pools with the night. Below `visibleFrom` the material is hidden, so three skips every
 * pool mesh (no draw call by day, and none while a room is on the screen).
 */
export function updateNightPool(material: ShaderMaterial, state: NightPoolState): void {
  const dark = state.night > NIGHT_POOLS.visibleFrom;
  material.visible = dark;
  if (!dark) return;
  const set = (name: string, value: number) => {
    const uniform = material.uniforms[name];
    if (uniform) uniform.value = value;
  };
  set("uStrength", state.night);
  set("uTime", state.time);
  set("uFlicker", state.flicker ? NIGHT_POOLS.flicker.amplitude : 0);
}
