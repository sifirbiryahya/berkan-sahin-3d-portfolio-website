import { describe, expect, it } from "vitest";

import { GARDEN_DECK } from "./garden/camp";
import { GYM_PLATFORM } from "./gym/layout";
import { LIGHTING } from "./lighting";
import { PALETTE } from "./palette";
import { BOAT } from "./scenery";
import { DAY_KEYFRAMES, type DayPalette } from "./timeOfDay";

/**
 * The shadow fill must not turn dark reds and browns plum or violet (owner rule, stage 15 QA).
 * A simple model of a shadowed surface: its albedo times the fill light's colour (linear light,
 * then to sRGB, as the screen shows it). Red albedo has little green and blue; a blue fill adds
 * more blue than green and the result lands between violet and magenta. The test mixes every
 * palette's hemisphere colours with the colours the scene is built from and holds the result's hue
 * out of the violet to pink band (the same band `tests/config/noPink.test.ts` scans for).
 */

const PURPLE_HUE_MIN = 255;
const PURPLE_HUE_MAX = 345;
const PURPLE_MIN_SATURATION = 0.25;
/** A surface seen by the sky only (a floor) and by sky and ground equally (a wall). */
const FILL_MIXES = { up: 0, side: 0.5 } as const;
const LINEAR_THRESHOLD = 0.04045;
const LINEAR_SCALE = 12.92;
const LINEAR_OFFSET = 0.055;
const LINEAR_GAMMA = 2.4;
const SRGB_THRESHOLD = 0.0031308;
const HUE_DEGREES = 60;
const HUE_TURN = 360;
const HALF = 0.5;

type Rgb = readonly [number, number, number];

function hexToLinear(hex: string): Rgb {
  const channel = (offset: number) => {
    const value = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return value <= LINEAR_THRESHOLD
      ? value / LINEAR_SCALE
      : ((value + LINEAR_OFFSET) / (1 + LINEAR_OFFSET)) ** LINEAR_GAMMA;
  };
  return [channel(1), channel(3), channel(5)];
}

function toSrgb(value: number): number {
  const clamped = Math.min(1, Math.max(0, value));
  return clamped <= SRGB_THRESHOLD
    ? clamped * LINEAR_SCALE
    : (1 + LINEAR_OFFSET) * clamped ** (1 / LINEAR_GAMMA) - LINEAR_OFFSET;
}

/** Hue (degrees) and saturation of a linear colour as it shows on the screen (sRGB, HSL). */
function hueAndSaturation(linear: Rgb): { hue: number; saturation: number } {
  const [r, g, b] = linear.map(toSrgb) as unknown as Rgb;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const lightness = (max + min) * HALF;
  const delta = max - min;
  if (delta === 0) return { hue: 0, saturation: 0 };
  const saturation = delta / (1 - Math.abs(2 * lightness - 1));
  let hue: number;
  if (max === r) hue = (g - b) / delta + (g < b ? 6 : 0);
  else if (max === g) hue = (b - r) / delta + 2;
  else hue = (r - g) / delta + 4;
  return { hue: (hue * HUE_DEGREES + HUE_TURN) % HUE_TURN, saturation };
}

function isPurplish(linear: Rgb): boolean {
  const { hue, saturation } = hueAndSaturation(linear);
  return hue >= PURPLE_HUE_MIN && hue <= PURPLE_HUE_MAX && saturation > PURPLE_MIN_SATURATION;
}

function lit(albedo: Rgb, light: Rgb): Rgb {
  return [albedo[0] * light[0], albedo[1] * light[1], albedo[2] * light[2]];
}

function mix(a: Rgb, b: Rgb, t: number): Rgb {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/** The colours the scene is made of that shadows turn plum when the fill is blue. */
const ALBEDOS: Record<string, string> = {
  brick: PALETTE.brick,
  oxblood: PALETTE.oxblood,
  walnut: PALETTE.walnut,
  "fire-pit deck": GARDEN_DECK.colors[0],
  "gym floor border": GYM_PLATFORM.tiles.zones[0]?.shades[0] ?? "#4a2523",
  "white sail": BOAT.palettes[0]?.sail ?? "#ffffff",
  white: "#ffffff",
};

const palettes: { name: string; palette: DayPalette }[] = DAY_KEYFRAMES.map((frame) => ({
  name: `${frame.hour} h`,
  palette: frame.palette,
}));

describe("the hemisphere fill of every time of day", () => {
  it.each(palettes)("keeps shadowed dark reds and browns out of violet at $name", ({ palette }) => {
    const sky = hexToLinear(palette.hemisphere.skyColor);
    const ground = hexToLinear(palette.hemisphere.groundColor);
    for (const [surface, mixShare] of Object.entries(FILL_MIXES)) {
      const fill = mix(sky, ground, mixShare);
      for (const [name, hex] of Object.entries(ALBEDOS)) {
        const result = lit(hexToLinear(hex), fill);
        const { hue, saturation } = hueAndSaturation(result);
        expect(
          isPurplish(result),
          `${name} (${surface}): hue ${hue.toFixed(0)}, s ${saturation.toFixed(2)}`,
        ).toBe(false);
      }
    }
  });

  it("starts from the squares's own evening look too (the LIGHTING hemisphere)", () => {
    const fill = hexToLinear(LIGHTING.hemisphere.skyColor);
    for (const [name, hex] of Object.entries(ALBEDOS)) {
      expect(isPurplish(lit(hexToLinear(hex), fill)), name).toBe(false);
    }
  });

  it("keeps the fill a grey-steel, not a saturated blue: blue never outweighs green by much", () => {
    const BLUE_OVER_GREEN_MAX = 1.5;
    for (const { name, palette } of palettes) {
      const [, g, b] = hexToLinear(palette.hemisphere.skyColor);
      expect(b / g, name).toBeLessThanOrEqual(BLUE_OVER_GREEN_MAX);
    }
  });

  it("keeps white sails white under every sun and fill together (no pink)", () => {
    for (const { name, palette } of palettes) {
      const sun = hexToLinear(palette.sun.color);
      const fill = hexToLinear(palette.hemisphere.skyColor);
      const light: Rgb = [
        sun[0] * palette.sun.intensity + fill[0] * palette.hemisphere.intensity,
        sun[1] * palette.sun.intensity + fill[1] * palette.hemisphere.intensity,
        sun[2] * palette.sun.intensity + fill[2] * palette.hemisphere.intensity,
      ];
      const sail = lit(hexToLinear(BOAT.palettes[0]?.sail ?? "#ffffff"), light);
      expect(isPurplish(sail), name).toBe(false);
    }
  });
});
