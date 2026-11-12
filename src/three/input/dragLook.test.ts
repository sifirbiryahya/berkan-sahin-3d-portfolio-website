import { describe, expect, it } from "vitest";

import { DragTracker } from "./dragLook";

const THRESHOLD = 10;

describe("DragTracker", () => {
  it("is not a drag until the pointer has travelled the threshold", () => {
    const drag = new DragTracker(THRESHOLD);
    expect(drag.down(1, 100, 100)).toBe(true);

    expect(drag.move(1, 104, 103)).toBeNull();
    expect(drag.dragging).toBe(false);
    // The drag starts where the threshold is crossed: no jump.
    expect(drag.move(1, 112, 100)).toEqual({ dx: 0, dy: 0 });
    expect(drag.dragging).toBe(true);
    expect(drag.move(1, 115, 96)).toEqual({ dx: 3, dy: -4 });
  });

  it("tells a drag from a click when the pointer is lifted", () => {
    const click = new DragTracker(THRESHOLD);
    click.down(1, 0, 0);
    click.move(1, 2, 2);
    expect(click.up(1)).toBe(false);

    const drag = new DragTracker(THRESHOLD);
    drag.down(1, 0, 0);
    drag.move(1, 50, 0);
    expect(drag.up(1)).toBe(true);
    expect(drag.dragging).toBe(false);
  });

  it("follows the first pointer only", () => {
    const drag = new DragTracker(THRESHOLD);
    drag.down(1, 0, 0);
    expect(drag.down(2, 0, 0)).toBe(false);
    expect(drag.move(2, 100, 0)).toBeNull();
    expect(drag.up(2)).toBe(false);
    expect(drag.move(1, 100, 0)).toEqual({ dx: 0, dy: 0 });
    expect(drag.move(1, 120, 5)).toEqual({ dx: 20, dy: 5 });
  });

  it("forgets the pointer on reset, ready for the next one", () => {
    const drag = new DragTracker(THRESHOLD);
    drag.down(1, 0, 0);
    drag.move(1, 50, 0);
    drag.reset();

    expect(drag.dragging).toBe(false);
    expect(drag.move(1, 80, 0)).toBeNull();
    expect(drag.down(3, 0, 0)).toBe(true);
  });
});
