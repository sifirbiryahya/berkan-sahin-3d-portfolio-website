/** Sky dome: a vertical gradient (horizon, middle, zenith) plus a glow around the sun. */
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
  uniform vec3 uGlow;
  uniform vec3 uSunDirection;
  uniform float uGlowPower;
  uniform float uMiddleHeight;
  uniform float uZenithHeight;
  varying vec3 vDirection;

  void main() {
    vec3 direction = normalize(vDirection);
    float h = max(direction.y, 0.0);
    vec3 color = mix(uHorizon, uMiddle, smoothstep(0.0, uMiddleHeight, h));
    color = mix(color, uZenith, smoothstep(uMiddleHeight, uZenithHeight, h));
    color += uGlow * pow(max(dot(direction, uSunDirection), 0.0), uGlowPower);
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`;
