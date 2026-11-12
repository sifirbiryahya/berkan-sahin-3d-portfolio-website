/**
 * Sky dome: a vertical gradient (horizon, middle, zenith), a wide glow, a halo and the sun disc;
 * at night the moon (disc and halo) and a field of stars. The time of day drives the colours and
 * the strengths (`uSunStrength`, `uMoonStrength`, `uStars`).
 */
export const SKY_VERTEX = /* glsl */ `
  varying vec3 vDirection;
  void main() {
    vDirection = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// Not tone mapped (fog is applied after tone mapping, so the horizon must be the plain fog colour);
// the colour space conversion is still needed.
export const SKY_FRAGMENT = /* glsl */ `
  uniform vec3 uHorizon;
  uniform vec3 uMiddle;
  uniform vec3 uZenith;
  uniform vec3 uSunDirection;
  uniform vec3 uSunColor;
  uniform float uSunSize;    // cosine of the disc radius
  uniform float uSunEdge;    // cosine of the disc radius plus its soft edge
  uniform float uSunStrength;
  uniform vec3 uHaloColor;
  uniform float uHaloPower;
  uniform float uHaloStrength;
  uniform vec3 uGlowColor;
  uniform float uGlowPower;
  uniform float uGlowStrength;
  uniform float uMiddleHeight;
  uniform float uZenithHeight;
  uniform vec3 uMoonDirection;
  uniform vec3 uMoonColor;
  uniform float uMoonSize;
  uniform float uMoonEdge;
  uniform vec3 uMoonHaloColor;
  uniform float uMoonHaloPower;
  uniform float uMoonHaloStrength;
  uniform float uMoonStrength;
  uniform float uStars;
  // Stars: cells per radian, share of cells lit, dot size (share of a cell); then fade-in from, to
  // (sine of the elevation) and brightness.
  uniform vec3 uStarField;
  uniform vec3 uStarFade;
  varying vec3 vDirection;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  float starAt(vec3 direction) {
    vec2 angles = vec2(atan(direction.z, direction.x), asin(clamp(direction.y, -1.0, 1.0)));
    vec2 grid = angles * uStarField.x;
    vec2 cell = floor(grid);
    float lit = step(uStarField.y, hash(cell));
    vec2 offset = vec2(hash(cell + 17.0), hash(cell + 31.0)) - 0.5;
    float dist = length(fract(grid) - 0.5 - offset * 0.6);
    float dot_ = 1.0 - smoothstep(0.0, uStarField.z, dist);
    float shade = 0.5 + 0.5 * hash(cell + 7.0);
    return lit * dot_ * shade;
  }

  void main() {
    vec3 direction = normalize(vDirection);
    float h = max(direction.y, 0.0);
    vec3 color = mix(uHorizon, uMiddle, smoothstep(0.0, uMiddleHeight, h));
    color = mix(color, uZenith, smoothstep(uMiddleHeight, uZenithHeight, h));

    if (uStars > 0.0) {
      float fade = smoothstep(uStarFade.x, uStarFade.y, h);
      color += vec3(starAt(direction) * uStars * fade * uStarFade.z);
    }

    float towardsSun = max(dot(direction, uSunDirection), 0.0);
    color += uGlowColor * (pow(towardsSun, uGlowPower) * uGlowStrength * uSunStrength);
    color += uHaloColor * (pow(towardsSun, uHaloPower) * uHaloStrength * uSunStrength);
    float disc = smoothstep(uSunEdge, uSunSize, dot(direction, uSunDirection));
    color = mix(color, uSunColor, disc * uSunStrength);

    if (uMoonStrength > 0.0) {
      float towardsMoon = max(dot(direction, uMoonDirection), 0.0);
      color += uMoonHaloColor * (pow(towardsMoon, uMoonHaloPower) * uMoonHaloStrength * uMoonStrength);
      float moon = smoothstep(uMoonEdge, uMoonSize, dot(direction, uMoonDirection));
      color = mix(color, uMoonColor, moon * uMoonStrength);
    }

    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`;
