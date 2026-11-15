/**
 * The wake of a boat as data (stage 12E, docs/adr/0020): a ring buffer of the last points of its
 * path, newest first when read, and the writing of those points into the vertex arrays of a ribbon.
 * Everything is preallocated: pushing, ageing and writing allocate nothing. Pure, no three.js.
 */
export interface WakeTrail {
  capacity: number;
  /** How many points are alive. */
  count: number;
  /** Index (in the ring) of the newest point. */
  head: number;
  x: Float32Array;
  z: Float32Array;
  /** Seconds since each point was made. */
  age: Float32Array;
}

export function createTrail(capacity: number): WakeTrail {
  return {
    capacity,
    count: 0,
    head: 0,
    x: new Float32Array(capacity),
    z: new Float32Array(capacity),
    age: new Float32Array(capacity),
  };
}

export function clearTrail(trail: WakeTrail): void {
  trail.count = 0;
  trail.head = 0;
}

/** The ring index of the `k`-th newest point (0 = the newest). */
function slot(trail: WakeTrail, k: number): number {
  return (trail.head - k + trail.capacity) % trail.capacity;
}

/** The slot of the newest point is the live one (it rides on the stern), the next one the last fixed one. */
const LAST_FIXED = 1;

function addPoint(trail: WakeTrail, x: number, z: number): void {
  trail.head = (trail.head + 1) % trail.capacity;
  trail.x[trail.head] = x;
  trail.z[trail.head] = z;
  trail.age[trail.head] = 0;
  trail.count = Math.min(trail.count + 1, trail.capacity);
}

/**
 * Adds the boat's stern at (x, z). The newest point is a live one that rides on the stern (its age
 * is reset, so the ribbon stays attached to it); it is left behind as a fixed point, and a new live
 * one starts, once the stern is `spacingM` from the last fixed point. The first push makes that
 * first fixed point, the second the live one at once, so a ribbon (two points) exists from the
 * start of the sailing.
 */
export function pushTrail(trail: WakeTrail, x: number, z: number, spacingM: number): void {
  if (trail.count < LAST_FIXED + 1) {
    addPoint(trail, x, z);
    return;
  }
  const fixed = slot(trail, LAST_FIXED);
  const dx = x - (trail.x[fixed] ?? x);
  const dz = z - (trail.z[fixed] ?? z);
  if (Math.hypot(dx, dz) >= spacingM) {
    // The live point is left here as a fixed one (so the fixed points are never closer than
    // `spacingM`); a new live point starts at the stern.
    trail.x[trail.head] = x;
    trail.z[trail.head] = z;
    addPoint(trail, x, z);
    return;
  }
  trail.x[trail.head] = x;
  trail.z[trail.head] = z;
  trail.age[trail.head] = 0;
}

/** Ages the points and lets the ones older than `lifeS` go (the oldest are last). */
export function ageTrail(trail: WakeTrail, dt: number, lifeS: number): void {
  for (let k = 0; k < trail.count; k += 1) {
    const at = slot(trail, k);
    trail.age[at] = (trail.age[at] ?? 0) + dt;
  }
  while (trail.count > 0 && (trail.age[slot(trail, trail.count - 1)] ?? 0) > lifeS) {
    trail.count -= 1;
  }
}

export interface RibbonStyle {
  lifeS: number;
  widthStartM: number;
  widthEndM: number;
  alpha: number;
  /** Height of the ribbon. */
  y: number;
}

const POSITION_COMPONENTS = 3;
const COLOR_COMPONENTS = 4;
const VERTICES_PER_POINT = 2;
const HALF = 1 / 2;
const MIN_DIRECTION = 1e-6;

/**
 * Writes the ribbon: two vertices per point, newest first (across the path, the width growing and
 * the opacity fading with age), into `positions` (x, y, z) and the alpha of `colors` (r, g, b, a:
 * the colour is set once). Returns how many indices of the ribbon's fixed index buffer
 * (`ribbonIndices`) are in use.
 */
export function writeRibbon(
  trail: WakeTrail,
  positions: Float32Array,
  colors: Float32Array,
  style: RibbonStyle,
): number {
  for (let k = 0; k < trail.count; k += 1) {
    const at = slot(trail, k);
    const x = trail.x[at] ?? 0;
    const z = trail.z[at] ?? 0;
    // The way the path runs here: between the neighbours (or this point and the one next to it).
    const before = slot(trail, Math.max(k - 1, 0));
    let after = slot(trail, Math.min(k + 1, trail.count - 1));
    let dx = (trail.x[before] ?? x) - (trail.x[after] ?? x);
    let dz = (trail.z[before] ?? z) - (trail.z[after] ?? z);
    let length = Math.hypot(dx, dz);
    if (length < MIN_DIRECTION) {
      // The live point and the fixed one it was just split from coincide: look one point further.
      after = slot(trail, Math.min(k + 2, trail.count - 1));
      dx = (trail.x[before] ?? x) - (trail.x[after] ?? x);
      dz = (trail.z[before] ?? z) - (trail.z[after] ?? z);
      length = Math.hypot(dx, dz);
    }
    if (length < MIN_DIRECTION) {
      dx = 0;
      dz = 1;
    } else {
      dx /= length;
      dz /= length;
    }
    const life = Math.min((trail.age[at] ?? 0) / style.lifeS, 1);
    const half = (style.widthStartM + (style.widthEndM - style.widthStartM) * life) * HALF;
    const left = k * VERTICES_PER_POINT;
    const right = left + 1;
    // Across the path: the direction turned a quarter.
    positions[left * POSITION_COMPONENTS] = x - dz * half;
    positions[left * POSITION_COMPONENTS + 1] = style.y;
    positions[left * POSITION_COMPONENTS + 2] = z + dx * half;
    positions[right * POSITION_COMPONENTS] = x + dz * half;
    positions[right * POSITION_COMPONENTS + 1] = style.y;
    positions[right * POSITION_COMPONENTS + 2] = z - dx * half;
    const alpha = style.alpha * (1 - life);
    colors[left * COLOR_COMPONENTS + COLOR_COMPONENTS - 1] = alpha;
    colors[right * COLOR_COMPONENTS + COLOR_COMPONENTS - 1] = alpha;
  }
  return Math.max(trail.count - 1, 0) * INDICES_PER_QUAD;
}

const INDICES_PER_QUAD = 6;

/** The ribbon's triangles for `capacity` points: a quad between each point and the next (facing up). */
export function ribbonIndices(capacity: number): Uint16Array {
  const indices = new Uint16Array(Math.max(capacity - 1, 0) * INDICES_PER_QUAD);
  for (let i = 0; i < capacity - 1; i += 1) {
    const a = i * VERTICES_PER_POINT;
    const quad = i * INDICES_PER_QUAD;
    // (left, right, next left) and (right, next right, next left), counter-clockwise seen from above.
    const right = a + 1;
    const nextLeft = a + VERTICES_PER_POINT;
    const nextRight = nextLeft + 1;
    indices.set([a, right, nextLeft, right, nextRight, nextLeft], quad);
  }
  return indices;
}
