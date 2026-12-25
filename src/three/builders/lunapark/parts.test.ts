import { DOT_FONT, DOT_GLYPH, LOW_SIGN_WEIGHT } from "@/config/lunapark/decor";
import { describe, expect, it } from "vitest";

import { boardBulb, bulb, glyphBlocks, signBars, signBulbs, signColumns, tierSign } from "./parts";

const AT = { x: 2, y: 3, z: 4 };
const RADIUS_M = 0.1;
const COLOR = "#ffcc66";
/** The octahedron has eight faces, the half that sticks out of a board four. */
const WHOLE = 8;
const HALF = 4;

const triangles = (geometry: ReturnType<typeof bulb>) =>
  (geometry.index?.count ?? geometry.getAttribute("position").count) / 3;

describe("glyphBlocks (stage 19B)", () => {
  it("joins equal runs under each other and covers every lit cell once", () => {
    expect(glyphBlocks(["XXX", ".X.", ".X.", "XXX"])).toEqual([
      { column: 0, row: 0, columns: 3, rows: 1 },
      { column: 1, row: 1, columns: 1, rows: 2 },
      { column: 0, row: 3, columns: 3, rows: 1 },
    ]);
  });
});

describe("the bulbs on a board (stage 18)", () => {
  it("are only the half in front of the board, to the side it is read from", () => {
    expect(triangles(bulb(AT, RADIUS_M, COLOR))).toBe(WHOLE);
    for (const way of [1, -1] as const) {
      const half = boardBulb(AT, RADIUS_M, COLOR, way);
      expect(triangles(half)).toBe(HALF);
      half.computeBoundingBox();
      const { min, max } = half.boundingBox ?? { min: AT, max: AT };
      expect(way === 1 ? min.z : max.z).toBeCloseTo(AT.z, 6);
      expect(way === 1 ? max.z : min.z).toBeCloseTo(AT.z + way * RADIUS_M, 6);
    }
  });

  it("write a text that faces its reader", () => {
    const sign = { text: "I", dotSpacingM: 0.2, dotRadiusM: 0.05, color: COLOR };
    const south = signBulbs(sign, AT, "south");
    const north = signBulbs(sign, AT, "north");
    expect(south.length).toBeGreaterThan(0);
    expect(north).toHaveLength(south.length);
    for (const dot of north) {
      dot.computeBoundingBox();
      expect(dot.boundingBox?.max.z).toBeCloseTo(AT.z, 6);
    }
  });

  it("are solid bars on the low tier: the same letters in the same place, for fewer triangles", () => {
    const sign = { text: "TREN", dotSpacingM: 0.2, dotRadiusM: 0.05, color: COLOR };
    const total = (parts: ReturnType<typeof signBars>) =>
      parts.reduce((sum, part) => sum + triangles(part), 0);
    const spanX = (parts: ReturnType<typeof signBars>) => {
      const xs = parts.flatMap((part) => {
        part.computeBoundingBox();
        return [part.boundingBox?.min.x ?? NaN, part.boundingBox?.max.x ?? NaN];
      });
      return [Math.min(...xs), Math.max(...xs)];
    };
    for (const [facing, way] of [
      ["south", 1],
      ["north", -1],
    ] as const) {
      const bars = signBars(sign, AT, facing);
      const bulbs = signBulbs(sign, AT, facing);
      expect(total(bars)).toBeLessThan(total(bulbs) / 2);
      // A bar reaches half a heavy cell past the middle of its last bulb, a bulb its own radius.
      const reach = (sign.dotSpacingM * LOW_SIGN_WEIGHT) / 2 - sign.dotRadiusM;
      const [left = NaN, right = NaN] = spanX(bulbs);
      expect(spanX(bars)[0]).toBeCloseTo(left - reach, 5);
      expect(spanX(bars)[1]).toBeCloseTo(right + reach, 5);
      expect(bars[0]?.getAttribute("normal").getZ(0)).toBeCloseTo(way, 5);
    }
    expect(tierSign(sign, AT, 0.5)).toHaveLength(signBars(sign, AT).length);
    expect(tierSign(sign, AT, 1)).toHaveLength(signBulbs(sign, AT).length);
  });
});

describe("DOT_FONT", () => {
  const TEXTS = [
    "LUNAPARK",
    "KORKU EVİ",
    "SİRK",
    "BİLET",
    "KAPMACA",
    "PATLAMIŞ",
    "MISIR",
    "KAHVE",
    "SOSİSLİ",
    "HIZLI TREN",
    "BALON",
    "ÇARPIŞAN OTO",
  ];
  /** The capital İ alone stands higher than the others: its dot and a blank row over the letter. */
  const RISE_ROWS = 2;

  it("has every letter of the Turkish signs, seven rows of five cells (the dot of İ over them)", () => {
    for (const letter of TEXTS.join("").replaceAll(" ", "")) {
      const glyph = DOT_FONT[letter];
      expect(glyph, letter).toHaveLength(DOT_GLYPH.rows + (letter === "İ" ? RISE_ROWS : 0));
      for (const row of glyph ?? []) expect(row, letter).toHaveLength(DOT_GLYPH.columns);
    }
  });

  it("writes İ as tall as the other capitals, with the dot clear above it", () => {
    const [dot, gap, ...body] = DOT_FONT["İ"] ?? [];
    expect(dot).toBe("..X..");
    expect(gap).toBe(".....");
    expect(body).toHaveLength(DOT_GLYPH.rows);
    for (const row of body) expect(row).toContain("X");
  });

  it("stands every letter on one line, the whole text with the dot centred on its place", () => {
    const sign = { text: "İN", dotSpacingM: 1, dotRadiusM: 0.1, color: "#ffffff" };
    const lows = (text: string) => {
      const ys = signBulbs({ ...sign, text }, { x: 0, y: 0, z: 0 }).map((part) => {
        part.computeBoundingBox();
        return [part.boundingBox?.min.y ?? NaN, part.boundingBox?.max.y ?? NaN];
      });
      return [
        Math.min(...ys.map(([low]) => low ?? NaN)),
        Math.max(...ys.map(([, up]) => up ?? NaN)),
      ];
    };
    const [low = NaN, high = NaN] = lows("İN");
    expect(low).toBeCloseTo(-high, 5);
    expect(high - low).toBeCloseTo(DOT_GLYPH.rows + RISE_ROWS - 1 + sign.dotRadiusM * 2, 5);
    // A text without the dot keeps its old place.
    const [plainLow = NaN] = lows("N");
    expect(plainLow).toBeCloseTo(-(DOT_GLYPH.rows - 1) / 2 - sign.dotRadiusM, 5);
  });

  it("leaves a blank place for a space", () => {
    const sign = { text: "A A", dotSpacingM: 1, dotRadiusM: 0.1, color: "#ffffff" };
    const one = signBulbs({ ...sign, text: "A" }, { x: 0, y: 0, z: 0 });
    expect(signBulbs(sign, { x: 0, y: 0, z: 0 })).toHaveLength(one.length * 2);
    expect(signColumns(sign.text)).toBe(17);
  });

  it("hangs a cedilla of at least two cells under its letter", () => {
    for (const letter of ["Ç", "Ş"]) {
      const cedilla = (DOT_FONT[letter] ?? []).slice(-2);
      expect(cedilla.join("").match(/X/g)?.length, letter).toBeGreaterThanOrEqual(2);
    }
  });
});
