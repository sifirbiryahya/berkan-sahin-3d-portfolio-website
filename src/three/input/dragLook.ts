/**
 * Turns one pointer's movement into a drag that turns the view (docs/adr/0014), and tells a drag
 * from a click: the pointer becomes a drag once it has travelled `thresholdPx` from where it went
 * down; until then it may still be a click (or a tap). Only the first pointer is followed: a second
 * finger neither drags nor stops the first one's drag. Plain logic, no DOM: unit-tested.
 */
export class DragTracker {
  private id: number | null = null;
  private lastX = 0;
  private lastY = 0;
  private startX = 0;
  private startY = 0;
  private active = false;

  constructor(private readonly thresholdPx: number) {}

  /** The pointer being followed is dragging the view. */
  get dragging(): boolean {
    return this.active;
  }

  /** A pointer went down: followed if no other one is. Returns whether it is followed. */
  down(id: number, x: number, y: number): boolean {
    if (this.id !== null) return false;
    this.id = id;
    this.startX = x;
    this.startY = y;
    this.lastX = x;
    this.lastY = y;
    this.active = false;
    return true;
  }

  /**
   * The pointer moved: how far the view should turn (pixels since the last move), or null while it
   * is not (yet) a drag or the pointer is not the one followed.
   */
  move(id: number, x: number, y: number): { dx: number; dy: number } | null {
    if (id !== this.id) return null;
    if (!this.active) {
      if (Math.hypot(x - this.startX, y - this.startY) < this.thresholdPx) return null;
      // The drag starts here: the way to the threshold does not turn the view (no jump).
      this.active = true;
      this.lastX = x;
      this.lastY = y;
      return { dx: 0, dy: 0 };
    }
    const delta = { dx: x - this.lastX, dy: y - this.lastY };
    this.lastX = x;
    this.lastY = y;
    return delta;
  }

  /** The pointer was lifted (or cancelled): returns whether it had been dragging. */
  up(id: number): boolean {
    if (id !== this.id) return false;
    const was = this.active;
    this.reset();
    return was;
  }

  /** Forgets the pointer (the window lost it). */
  reset(): void {
    this.id = null;
    this.active = false;
  }
}
