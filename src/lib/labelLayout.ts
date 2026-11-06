/**
 * Where the name plaques of the houses go on the screen (docs/adr/0012). Each plaque hangs from a
 * point above its house; this finds the nearest free place for it: inside the safe area of the
 * screen, clear of the plaques already placed and of the parts of the page that cover the scene
 * (heading panel, gear, bar). Pure and allocation-free: the frame loop calls it for every plaque.
 *
 * A rectangle is four numbers in a flat array: left, top, right, bottom (CSS pixels).
 */

export const RECT_STRIDE = 4;
const LEFT = 0;
const TOP = 1;
const RIGHT = 2;
const BOTTOM = 3;
const HALF = 1 / 2;
const PER_BLOCKER = 2;

export interface PlaqueSize {
  width: number;
  /** Height of the pill. */
  height: number;
  /** The pointer under the pill; it hangs below the anchor and takes room too. */
  tail: number;
}

export interface PlaqueSpot {
  /** Horizontal centre of the pill. */
  x: number;
  /** The bottom of the pill: where the pointer starts. */
  y: number;
}

/** Writes a rectangle into `rects` at slot `index`. */
export function writeRect(
  rects: Float64Array,
  index: number,
  left: number,
  top: number,
  right: number,
  bottom: number,
): void {
  const at = index * RECT_STRIDE;
  rects[at + LEFT] = left;
  rects[at + TOP] = top;
  rects[at + RIGHT] = right;
  rects[at + BOTTOM] = bottom;
}

/** Does the box overlap any of the first `count` rectangles, or come closer to one than `gap`? */
function blocked(
  rects: Float64Array,
  count: number,
  left: number,
  top: number,
  right: number,
  bottom: number,
  gap: number,
): boolean {
  for (let index = 0; index < count; index += 1) {
    const at = index * RECT_STRIDE;
    if (
      left < (rects[at + RIGHT] ?? 0) + gap &&
      right > (rects[at + LEFT] ?? 0) - gap &&
      top < (rects[at + BOTTOM] ?? 0) + gap &&
      bottom > (rects[at + TOP] ?? 0) - gap
    ) {
      return true;
    }
  }
  return false;
}

/** Keeps `value` in `[min, max]`; a range that is not there (min > max) gives its middle. */
function keep(value: number, min: number, max: number): number {
  return min > max ? (min + max) * HALF : Math.min(Math.max(value, min), max);
}

/** Candidate 0 is the start; then, per blocker, the plaque left of it and right of it. */
function candidateX(
  index: number,
  start: number,
  blockers: Float64Array,
  halfWidth: number,
  gap: number,
): number {
  if (index === 0) return start;
  const at = Math.floor((index - 1) / PER_BLOCKER) * RECT_STRIDE;
  return (index - 1) % PER_BLOCKER === 0
    ? (blockers[at + LEFT] ?? 0) - gap - halfWidth
    : (blockers[at + RIGHT] ?? 0) + gap + halfWidth;
}

/** Candidate 0 is the start; then, per blocker, the plaque above it and below it. */
function candidateTop(
  index: number,
  start: number,
  blockers: Float64Array,
  boxHeight: number,
  gap: number,
): number {
  if (index === 0) return start;
  const at = Math.floor((index - 1) / PER_BLOCKER) * RECT_STRIDE;
  return (index - 1) % PER_BLOCKER === 0
    ? (blockers[at + TOP] ?? 0) - gap - boxHeight
    : (blockers[at + BOTTOM] ?? 0) + gap;
}

/**
 * Places one plaque. `anchorX`/`anchorY` is the point it hangs from (bottom centre of the pill),
 * `area` the safe rectangle on the screen, `blockers` the first `count` rectangles it must keep
 * `gap` pixels away from. The plaque stays where its house is when that is free; otherwise it
 * moves to the nearest free place (above, below or beside whatever is in the way, found by trying
 * every edge of every blocker as a candidate position). When there is no free place at all it stays
 * as close to its house as the safe area allows. Writes the answer into `out` and returns it.
 */
export function placePlaque(
  anchorX: number,
  anchorY: number,
  size: PlaqueSize,
  area: Float64Array,
  blockers: Float64Array,
  count: number,
  gap: number,
  out: PlaqueSpot,
): PlaqueSpot {
  const { width, height, tail } = size;
  const boxHeight = height + tail;
  const halfWidth = width * HALF;
  const minX = (area[LEFT] ?? 0) + halfWidth;
  const maxX = (area[RIGHT] ?? 0) - halfWidth;
  const minTop = area[TOP] ?? 0;
  const maxTop = (area[BOTTOM] ?? 0) - boxHeight;

  const x0 = keep(anchorX, minX, maxX);
  const top0 = keep(anchorY - height, minTop, maxTop);
  const free = (x: number, top: number): boolean =>
    !blocked(blockers, count, x - halfWidth, top, x + halfWidth, top + boxHeight, gap);

  let bestX = x0;
  let bestTop = top0;
  if (!free(x0, top0)) {
    let bestCost = Infinity;
    // Candidate coordinates: where the plaque would be, and flush against each side of each blocker.
    const slots = PER_BLOCKER * count + 1;
    for (let ix = 0; ix < slots; ix += 1) {
      const x = keep(candidateX(ix, x0, blockers, halfWidth, gap), minX, maxX);
      for (let it = 0; it < slots; it += 1) {
        const top = keep(candidateTop(it, top0, blockers, boxHeight, gap), minTop, maxTop);
        const cost = (x - x0) * (x - x0) + (top - top0) * (top - top0);
        if (cost < bestCost && free(x, top)) {
          bestCost = cost;
          bestX = x;
          bestTop = top;
        }
      }
    }
  }
  out.x = bestX;
  out.y = bestTop + height;
  return out;
}
