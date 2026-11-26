import { AdditiveBlending, Color, ShaderMaterial } from "three";

import { NIGHT_POOLS } from "@/config/nightPools";

/** One turn of the flicker's sine (radians). */
const TURN_RAD = Math.PI * 2;
/**
 * The flicker's clock wraps after exactly one turn of its sine, so `uTime` stays small and `sin()`
 * keeps its precision on GPUs with half-precision floats (the wrap is invisible: the sine repeats).
 */
const FLICKER_PERIOD_S = TURN_RAD / NIGHT_POOLS.flicker.speedRadS;

/**
 * The shared material of the night light pools (stage 15F): a soft warm disc with a feathered
 * clip box, added on top of the ground. Additive, no depth write, not fogged, not tone mapped (the
 * same pattern as the square's lantern pools in `NightLights`). Per instance: the matrix (place and
 * size), `instanceColor.r` (the pool's strength) and `aClip` (minX, minZ, maxX, maxZ of the box the
 * pool may not leave).
 */

export const POOL_VERTEX = /* glsl */ `
  attribute vec4 aClip;
  uniform float uPhaseX;
  uniform float uPhaseZ;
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
      vPhase = instanceMatrix[3].x * uPhaseX + instanceMatrix[3].z * uPhaseZ;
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
      uPhaseX: { value: flicker.phasePerMetre.x },
      uPhaseZ: { value: flicker.phasePerMetre.z },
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

/** Sets a uniform that `createNightPoolMaterial` made (nothing is allocated: this runs every frame). */
function setUniform(material: ShaderMaterial, name: string, value: number): void {
  const uniform = material.uniforms[name];
  if (uniform) uniform.value = value;
}

/**
 * Fade the pools with the night (`night` is the time of day's share of night, 0 by day). `time` is
 * the seconds on the flicker's clock (it stops under reduced motion) and `flickers` whether the
 * flicker moves at all. Below `visibleFrom` the material is hidden, so three skips every pool mesh
 * (no draw call by day, and none while a room is on the screen). Scalars in, nothing allocated: it
 * runs every frame.
 */
export function updateNightPool(
  material: ShaderMaterial,
  night: number,
  time: number,
  flickers: boolean,
): void {
  const dark = night > NIGHT_POOLS.visibleFrom;
  material.visible = dark;
  if (!dark) return;
  setUniform(material, "uStrength", night);
  setUniform(material, "uTime", time % FLICKER_PERIOD_S);
  setUniform(material, "uFlicker", flickers ? NIGHT_POOLS.flicker.amplitude : 0);
}
