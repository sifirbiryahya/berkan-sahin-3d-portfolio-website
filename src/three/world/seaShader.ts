import type { SeaVariant } from "@/config/lighting";
import { FOAM_SPOTS } from "@/config/scenery";

/**
 * The sea: wave normals from a few sine waves, Fresnel sky reflection, sun glint, horizon
 * darkening, surf foam along the quay and around the rocks, foam on the wave crests, fog. The foam
 * is made from a little value noise (a handful of ALU operations, no texture).
 *
 * Two fragment shaders share every line of the water itself (waves, palette, Fresnel, glint,
 * horizon) and differ only in the foam: "full" is the one above, "cheap" (the low tier) keeps one
 * plain surf band along the quay and drops the noise, the rock loop and the crest foam
 * (`config/lighting.ts` `SEA_VARIANT_BY_TIER`, docs/adr/0011 addendum).
 */
export const SEA_VERTEX = /* glsl */ `
  #include <common>
  #include <fog_pars_vertex>
  varying vec3 vWorld;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    vec4 mvPosition = viewMatrix * world;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

/** Uniforms and varyings of the water itself: both variants. */
const WATER_DECLARATIONS = /* glsl */ `
  #include <common>
  #include <fog_pars_fragment>
  uniform float uTime;
  uniform vec3 uDeep;
  uniform vec3 uShallow;
  uniform vec3 uSky;
  uniform vec3 uHorizonColor;
  uniform vec3 uHorizon; // camera distances where the water starts to darken and is darkest; the strength
  uniform vec3 uSunDirection;
  uniform vec3 uSunColor;
  uniform vec4 uWaves[4]; // heading x, heading z, frequency, slope (= amplitude in metres)
  uniform float uCoastX;
  uniform float uShallowRange;
  uniform float uFresnelPower;
  uniform float uFresnelBase;
  uniform float uGlintPower;
  uniform float uGlintStrength;
  uniform float uWaveFade;
  uniform vec3 uFoamColor;
  uniform vec4 uShore;   // width (m), share of the band that stays solid, wash speed, noise scale
  uniform vec2 uShoreMix; // breakup, strength
  uniform vec4 uShoreWash;  // spatial phase per metre, least reach, lace tear, distance where no quay
  uniform vec3 uFoamFade; // camera distances where the crest foam starts to fade and is gone; surf: gone at far * z
  varying vec3 vWorld;
`;

/** What only the full foam needs: the noise, the crest foam and the rocks in the sea. */
const FULL_DECLARATIONS = /* glsl */ `
  uniform vec4 uCrest;   // threshold, soft edge, noise scale, breakup
  uniform float uCrestStrength;
  uniform float uHeightScale; // 1 / the sum of the wave amplitudes
  uniform vec4 uShoreNoise; // breakup drift (x), lace drift (z), lace scale, wash phase gain of the breakup
  uniform vec4 uCrestNoise; // patch drift x and z, grain scale, grain drift
  uniform float uCrestGrainFloor; // share of the foam the grain never removes
  uniform vec4 uSpots[${FOAM_SPOTS.length}]; // rocks in the sea: x, z, radius at the water line, surf reach (x quay)

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float valueNoise(vec2 p) {
    vec2 cell = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(cell), hash21(cell + vec2(1.0, 0.0)), f.x),
      mix(hash21(cell + vec2(0.0, 1.0)), hash21(cell + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  // Distance from this point of the water to the nearest shore: the quay (a straight line along
  // uCoastX) or one of the rocks.
  float shoreDistance() {
    float nearest = vWorld.x >= uCoastX ? vWorld.x - uCoastX : uShoreWash.w;
    for (int i = 0; i < ${FOAM_SPOTS.length}; i++) {
      vec4 spot = uSpots[i];
      // A wider band is the same as a shorter distance in units of the quay's reach.
      nearest = min(nearest, max(length(vWorld.xz - spot.xy) - spot.z, 0.0) / spot.w);
    }
    return nearest;
  }
`;

/** The water: waves, palette, Fresnel reflection, horizon darkening and the sun's glint. Leaves \`color\`, \`height\` and \`distanceToCamera\`. */
const WATER_BODY = /* glsl */ `
    vec2 slope = vec2(0.0);
    float height = 0.0;
    for (int i = 0; i < 4; i++) {
      vec4 wave = uWaves[i];
      float phase = dot(wave.xy, vWorld.xz) * wave.z + sqrt(9.8 * wave.z) * uTime;
      slope += wave.xy * (wave.w * wave.z * cos(phase));
      height += wave.w * sin(phase);
    }
    vec3 toCamera = cameraPosition - vWorld;
    float distanceToCamera = length(toCamera);
    // Waves flatten with distance (they would only alias into moire).
    slope *= 1.0 / (1.0 + distanceToCamera * uWaveFade);
    vec3 normal = normalize(vec3(-slope.x, 1.0, -slope.y));
    vec3 view = toCamera / distanceToCamera;

    float fresnel = mix(uFresnelBase, 1.0, pow(1.0 - max(dot(normal, view), 0.0), uFresnelPower));
    float shore = 1.0 - smoothstep(0.0, uShallowRange, vWorld.x - uCoastX);
    vec3 water = mix(uDeep, uShallow, shore);
    vec3 color = mix(water, uSky, fresnel);
    // Far water is darker than near water (deep sea under a bright sky, not a pale band at the horizon).
    color = mix(color, uHorizonColor, smoothstep(uHorizon.x, uHorizon.y, distanceToCamera) * uHorizon.z);

    vec3 mirrored = reflect(-uSunDirection, normal);
    color += uSunColor * (pow(max(dot(mirrored, view), 0.0), uGlintPower) * uGlintStrength);
`;

/** Full foam: surf along every shore torn up by noise, and foam on the wave crests. */
const FULL_FOAM = /* glsl */ `
    height *= uHeightScale; // -1 .. 1

    // Surf: a band along every shore that washes in and out, torn up by noise (each stretch of
    // shore has its own phase), solid at the rock and lacy at its front.
    float t = uTime * uShore.z;
    vec2 shoreUv = vWorld.xz * uShore.w;
    float breakup = valueNoise(shoreUv + vec2(t * uShoreNoise.x, 0.0));
    float lace = valueNoise(shoreUv * uShoreNoise.z - vec2(0.0, t * uShoreNoise.y));
    float wash = 0.5 + 0.5 * sin(t + breakup * uShoreNoise.w + (vWorld.x + vWorld.z) * uShoreWash.x);
    float reach = uShore.x * mix(uShoreWash.y, 1.0, wash);
    // 0 at the shore, 1 at the front of the wash; noise tears the front into lace.
    float across = shoreDistance() / max(reach, 0.001);
    float torn = across + (lace - 0.5) * uShoreWash.z + (breakup - 0.5) * uShoreMix.x;
    float surf = 1.0 - smoothstep(uShore.y, 1.0, torn);
    float surfFade = 1.0 - smoothstep(uFoamFade.y, uFoamFade.y * uFoamFade.z, distanceToCamera);

    // Crest foam: patches where the summed wave height is high, near the camera only.
    float patches = valueNoise(vWorld.xz * uCrest.z + uTime * uCrestNoise.xy);
    float grain = valueNoise(vWorld.xz * uCrest.z * uCrestNoise.z - vec2(uTime * uCrestNoise.w, 0.0));
    float crest = smoothstep(uCrest.x, uCrest.x + uCrest.y, height + (patches - 0.5) * uCrest.w);
    crest *= mix(uCrestGrainFloor, 1.0, grain);
    float crestFade = 1.0 - smoothstep(uFoamFade.x, uFoamFade.y, distanceToCamera);

    float foam = max(surf * surfFade * uShoreMix.y, crest * crestFade * uCrestStrength);
`;

/**
 * Cheap foam: the same wash as the full surf, along the quay only and without noise: no value
 * noise, no loop over the rocks, no crest foam.
 */
const CHEAP_FOAM = /* glsl */ `
    float wash = 0.5 + 0.5 * sin(uTime * uShore.z + (vWorld.x + vWorld.z) * uShoreWash.x);
    float reach = uShore.x * mix(uShoreWash.y, 1.0, wash);
    float quayDistance = vWorld.x >= uCoastX ? vWorld.x - uCoastX : uShoreWash.w;
    float surf = 1.0 - smoothstep(uShore.y, 1.0, quayDistance / max(reach, 0.001));
    float surfFade = 1.0 - smoothstep(uFoamFade.y, uFoamFade.y * uFoamFade.z, distanceToCamera);
    float foam = surf * surfFade * uShoreMix.y;
`;

const FOAM: Record<SeaVariant, { declarations: string; body: string }> = {
  full: { declarations: FULL_DECLARATIONS, body: FULL_FOAM },
  cheap: { declarations: "", body: CHEAP_FOAM },
};

/** The fragment shader of a sea variant (the vertex shader is the same for both). */
export function seaFragment(variant: SeaVariant): string {
  const { declarations, body } = FOAM[variant];
  return /* glsl */ `
  ${WATER_DECLARATIONS}
  ${declarations}
  void main() {
    ${WATER_BODY}
    ${body}
    color = mix(color, uFoamColor, clamp(foam, 0.0, 1.0));

    gl_FragColor = vec4(color, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;
}
