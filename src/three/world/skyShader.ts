/** Sky dome: a vertical gradient (horizon, middle, zenith), a wide glow, a halo and the sun disc. */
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
  uniform vec3 uHaloColor;
  uniform float uHaloPower;
  uniform float uHaloStrength;
  uniform vec3 uGlowColor;
  uniform float uGlowPower;
  uniform float uGlowStrength;
  uniform float uMiddleHeight;
  uniform float uZenithHeight;
  varying vec3 vDirection;

  void main() {
    vec3 direction = normalize(vDirection);
    float h = max(direction.y, 0.0);
    vec3 color = mix(uHorizon, uMiddle, smoothstep(0.0, uMiddleHeight, h));
    color = mix(color, uZenith, smoothstep(uMiddleHeight, uZenithHeight, h));

    float towardsSun = max(dot(direction, uSunDirection), 0.0);
    color += uGlowColor * (pow(towardsSun, uGlowPower) * uGlowStrength);
    color += uHaloColor * (pow(towardsSun, uHaloPower) * uHaloStrength);
    float disc = smoothstep(uSunEdge, uSunSize, dot(direction, uSunDirection));
    color = mix(color, uSunColor, disc);

    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`;
