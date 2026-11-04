/** Cheap sea: wave normals from a few sine waves, Fresnel sky reflection, sun glint, fog. */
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

export const SEA_FRAGMENT = /* glsl */ `
  #include <common>
  #include <fog_pars_fragment>
  uniform float uTime;
  uniform vec3 uDeep;
  uniform vec3 uShallow;
  uniform vec3 uSky;
  uniform vec3 uSunDirection;
  uniform vec3 uSunColor;
  uniform vec4 uWaves[4]; // heading x, heading z, frequency, slope
  uniform float uCoastX;
  uniform float uShallowRange;
  uniform float uFresnelPower;
  uniform float uFresnelBase;
  uniform float uGlintPower;
  uniform float uGlintStrength;
  uniform float uWaveFade;
  varying vec3 vWorld;

  void main() {
    vec2 slope = vec2(0.0);
    for (int i = 0; i < 4; i++) {
      vec4 wave = uWaves[i];
      float phase = dot(wave.xy, vWorld.xz) * wave.z + sqrt(9.8 * wave.z) * uTime;
      slope += wave.xy * (wave.w * wave.z * cos(phase));
    }
    vec3 toCamera = cameraPosition - vWorld;
    // Waves flatten with distance (they would only alias into moire).
    slope *= 1.0 / (1.0 + length(toCamera) * uWaveFade);
    vec3 normal = normalize(vec3(-slope.x, 1.0, -slope.y));
    vec3 view = normalize(toCamera);

    float fresnel = mix(uFresnelBase, 1.0, pow(1.0 - max(dot(normal, view), 0.0), uFresnelPower));
    float shore = 1.0 - smoothstep(0.0, uShallowRange, vWorld.x - uCoastX);
    vec3 water = mix(uDeep, uShallow, shore);
    vec3 color = mix(water, uSky, fresnel);

    vec3 mirrored = reflect(-uSunDirection, normal);
    color += uSunColor * (pow(max(dot(mirrored, view), 0.0), uGlintPower) * uGlintStrength);

    gl_FragColor = vec4(color, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;
