import { describe, expect, it } from "vitest";

import { MinHeap } from "./heap";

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
