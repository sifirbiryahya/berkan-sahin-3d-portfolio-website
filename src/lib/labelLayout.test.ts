import { describe, expect, it } from "vitest";

import { placePlaque, writeRect, type PlaqueSpot } from "./labelLayout";

const SIZE = { width: 100, height: 40, tail: 7 };
const GAP = 8;
const AREA = new Float64Array([12, 12, 1012, 788]);

type Box = [number, number, number, number];

function rects(...boxes: Box[]): Float64Array {
  const out = new Float64Array(boxes.length * 4);
  boxes.forEach((box, index) => writeRect(out, index, ...box));
  return out;
}

function place(anchorX: number, anchorY: number, blockers: Float64Array, area = AREA) {
  const out: PlaqueSpot = { x: 0, y: 0 };
  placePlaque(anchorX, anchorY, SIZE, area, blockers, blockers.length / 4, GAP, out);
  return out;
}

/** The box a spot takes: pill and pointer. */
function boxOf(spot: PlaqueSpot): Box {
  return [
    spot.x - SIZE.width / 2,
    spot.y - SIZE.height,
    spot.x + SIZE.width / 2,
    spot.y + SIZE.tail,
  ];
}

function overlaps(a: Box, b: Box, gap = 0): boolean {
  return a[0] < b[2] + gap && a[2] > b[0] - gap && a[1] < b[3] + gap && a[3] > b[1] - gap;
}

describe("placePlaque", () => {
  it("leaves a plaque where its house is when nothing is in the way", () => {
    expect(place(500, 300, rects())).toEqual({ x: 500, y: 300 });
  });

  it("pulls it inside the safe area on every side, pointer included", () => {
    expect(place(-50, 300, rects()).x).toBe(62);
    expect(place(5000, 300, rects()).x).toBe(962);
    expect(place(500, -20, rects()).y).toBe(12 + SIZE.height);
    expect(place(500, 5000, rects()).y).toBe(788 - SIZE.tail);
  });

  it("centres a plaque in an area too narrow for it", () => {
    expect(place(10, 300, rects(), new Float64Array([0, 0, 80, 788])).x).toBe(40);
  });

  it("moves out of the way of a plaque already placed, with the gap, by the shortest way", () => {
    const other: Box = [450, 250, 550, 297];
    const spot = place(500, 290, rects(other));
    expect(overlaps(boxOf(spot), other, GAP)).toBe(false);
    // Nearest free place: straight up or down, not a long slide sideways.
    expect(Math.abs(spot.x - 500)).toBeLessThanOrEqual(108);
    expect(Math.abs(spot.y - 290)).toBeLessThanOrEqual(60);
  });

  it("keeps clear of the heading panel, the gear and the bar, and inside the safe area", () => {
    const brand: Box = [24, 24, 360, 110];
    const bar: Box = [200, 690, 800, 776];
    const gear: Box = [960, 24, 1004, 68];
    for (const [x, y] of [
      [100, 60],
      [500, 740],
      [980, 50],
    ] as const) {
      const spot = place(x, y, rects(brand, bar, gear));
      const box = boxOf(spot);
      for (const blocker of [brand, bar, gear]) expect(overlaps(box, blocker, GAP)).toBe(false);
      expect(box[0]).toBeGreaterThanOrEqual(12);
      expect(box[2]).toBeLessThanOrEqual(1012);
      expect(box[1]).toBeGreaterThanOrEqual(12);
      expect(box[3]).toBeLessThanOrEqual(788);
    }
  });

  it("places four crowded plaques one after the other without any two touching", () => {
    const placed = new Float64Array(4 * 4);
    const anchors = [
      [500, 200],
      [470, 215],
      [540, 210],
      [520, 230],
    ] as const;
    const boxes: Box[] = [];
    anchors.forEach(([x, y], index) => {
      const box = boxOf(place(x, y, placed.slice(0, index * 4)));
      boxes.push(box);
      writeRect(placed, index, ...box);
    });
    for (let i = 0; i < boxes.length; i += 1) {
      for (let j = i + 1; j < boxes.length; j += 1) {
        const a = boxes[i];
        const b = boxes[j];
        if (a && b) expect(overlaps(a, b, GAP)).toBe(false);
      }
    }
  });

  it("stays as near its house as the safe area allows when there is no free place", () => {
    const wall: Box = [0, 0, 1024, 800];
    expect(place(500, 300, rects(wall))).toEqual({ x: 500, y: 300 });
  });

  it("writes into the given object and returns it", () => {
    const out: PlaqueSpot = { x: 0, y: 0 };
    expect(placePlaque(500, 300, SIZE, AREA, rects(), 0, GAP, out)).toBe(out);
  });
});
