import { describe, expect, it } from "vitest";

import { MinHeap } from "./heap";
import {
  cellCenter,
  cellCol,
  cellIndex,
  cellRow,
  colOf,
  createGrid,
  inBounds,
  isFree,
  isWalkable,
  rowOf,
} from "./grid";
import { gridFromMap } from "./gridFixtures";

describe("grid addressing", () => {
  const grid = createGrid({ minX: -5, maxX: 5, minZ: 10, maxZ: 16 }, 0.5);

  it("covers the bounds, rounding the cell count up", () => {
    expect(grid.cols).toBe(20);
    expect(grid.rows).toBe(12);
    expect(createGrid({ minX: 0, maxX: 1.1, minZ: 0, maxZ: 0.1 }, 0.5)).toMatchObject({
      cols: 3,
      rows: 1,
    });
    expect(createGrid({ minX: 0, maxX: 0, minZ: 0, maxZ: 0 }, 1)).toMatchObject({
      cols: 1,
      rows: 1,
    });
  });

  it("maps cells to indices and back", () => {
    const index = cellIndex(grid, 7, 4);
    expect(cellCol(grid, index)).toBe(7);
    expect(cellRow(grid, index)).toBe(4);
  });

  it("maps world coordinates to cells and cell centres back into the same cell", () => {
    expect(colOf(grid, -5)).toBe(0);
    expect(colOf(grid, -4.51)).toBe(0);
    expect(colOf(grid, -4.49)).toBe(1);
    expect(rowOf(grid, 13)).toBe(6);
    const centre = cellCenter(grid, cellIndex(grid, 3, 2));
    expect(centre).toEqual({ x: -3.25, z: 11.25 });
    expect(colOf(grid, centre.x)).toBe(3);
    expect(rowOf(grid, centre.z)).toBe(2);
  });

  it("treats cells outside the grid as blocked", () => {
    expect(inBounds(grid, 0, 0)).toBe(true);
    expect(inBounds(grid, 20, 0)).toBe(false);
    expect(inBounds(grid, 0, -1)).toBe(false);
    expect(isFree(grid, 20, 0)).toBe(false);
    expect(isWalkable(grid, { x: 100, z: 100 })).toBe(false);
    expect(isWalkable(grid, { x: 0, z: 13 })).toBe(true);
  });

  it("reads blocked cells from a drawn map", () => {
    const drawn = gridFromMap(["..#", "..."]);
    expect(isFree(drawn, 2, 0)).toBe(false);
    expect(isFree(drawn, 0, 0)).toBe(true);
    expect(isWalkable(drawn, { x: 2.5, z: 0.5 })).toBe(false);
  });
});

describe("MinHeap", () => {
  it("pops items in priority order", () => {
    const heap = new MinHeap();
    const priorities = [5, 3, 8, 1, 9, 2, 7, 3.5, 0, 6];
    priorities.forEach((priority, item) => heap.push(item, priority));
    expect(heap.size).toBe(priorities.length);
    const order: number[] = [];
    for (let item = heap.pop(); item !== undefined; item = heap.pop()) order.push(item);
    const sorted = priorities
      .map((priority, item) => ({ priority, item }))
      .sort((a, b) => a.priority - b.priority)
      .map((entry) => entry.item);
    expect(order).toEqual(sorted);
    expect(heap.size).toBe(0);
  });

  it("returns undefined when empty and survives one item", () => {
    const heap = new MinHeap();
    expect(heap.pop()).toBeUndefined();
    heap.push(42, 1);
    expect(heap.pop()).toBe(42);
    expect(heap.pop()).toBeUndefined();
  });

  it("stays ordered under interleaved pushes and pops", () => {
    const heap = new MinHeap();
    heap.push(1, 10);
    heap.push(2, 4);
    expect(heap.pop()).toBe(2);
    heap.push(3, 1);
    heap.push(4, 7);
    expect(heap.pop()).toBe(3);
    expect(heap.pop()).toBe(4);
    expect(heap.pop()).toBe(1);
  });
});
