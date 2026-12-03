/**
 * Simplification of the vertex-colour bake (docs/adr/0023): a baked model above its triangle cap is
 * welded and simplified part by part with meshoptimizer, the normals and the vertex colours kept in
 * the error measure, so a model of hundreds of thousands of triangles becomes a few thousand.
 *
 * `meshoptimizer` is a dev dependency used only by the bake scripts, offline; it never reaches the
 * browser (docs/adr/0022). Plain Node, so it runs on Windows and macOS (CLAUDE.md rule 12).
 */
import { MeshoptSimplifier } from "meshoptimizer/simplifier";

import { triangleCount, withoutDegenerateTriangles, ZERO_AREA } from "./modelBake.mjs";

const INDICES_PER_TRIANGLE = 3;
const MISSING_VERTEX = 0xffffffff;
/** Normal (3) and colour (3) of a vertex, in the simplifier's attribute buffer. */
const ATTRIBUTE_STRIDE = 6;
/**
 * How strongly the simplifier keeps normals and colours in place (meshoptimizer's attribute weights:
 * a change of 1/weight over a distance d counts like a move of d). Colours weigh more than normals:
 * the colour borders (a red pad on a black frame) are what the eye follows on a flat-shaded machine.
 */
export const SIMPLIFY_NORMAL_WEIGHT = 0.5;
export const SIMPLIFY_COLOR_WEIGHT = 1;
/** The error limit is relative to the model's size; 1 means "reach the target count" (as in atlasBake). */
const SIMPLIFY_ERROR_LIMIT = 1;
/**
 * No `LockBorder`: open borders may move, or thin shells keep their triangles (as in atlasBake).
 * No `Prune` either (atlasBake uses it): with an error limit of 1 it may remove every small shell of
 * a machine (bolts, cables, a plate's rim), and a part made of shells comes out empty.
 */
const SIMPLIFY_FLAGS = [];
/** When a run stays above the cap, the targets shrink by the overshoot and this margin, at most this often. */
const RETRY_MARGIN = 0.97;
const MAX_RETRIES = 6;
/**
 * Vertices are welded when their positions are equal and their normals and colours agree to this
 * many steps per unit (a UV seam splits a vertex the bake no longer needs to split).
 */
const WELD_STEPS = 1000;
/** A part never gets a smaller share than this (or its own count): a small part should not vanish. */
const MIN_PART_SHARE = 12;

/**
 * Merge the vertices of a part that the baked file cannot tell apart (same position, and the same
 * normal and colour to 1/1000): the source's UV seams split vertices that, without UVs, are one.
 * Without welding the simplifier sees every seam as a border and cannot reduce the mesh. The first
 * vertex of a group is kept; the triangles keep their order.
 * @param {import("./modelBake.mjs").BakedPart} part
 * @returns {import("./modelBake.mjs").BakedPart}
 */
export function weldPart(part) {
  const keys = new Map();
  const out = { name: part.name, positions: [], normals: [], colors: [], indices: [] };
  const remap = new Int32Array(part.positions.length / 3).fill(-1);
  const step = (value) => Math.round(value * WELD_STEPS);
  for (const index of part.indices) {
    if (remap[index] !== -1) {
      out.indices.push(remap[index] ?? 0);
      continue;
    }
    const at = index * 3;
    const key = [
      Math.fround(part.positions[at] ?? 0),
      Math.fround(part.positions[at + 1] ?? 0),
      Math.fround(part.positions[at + 2] ?? 0),
      step(part.normals[at] ?? 0),
      step(part.normals[at + 1] ?? 0),
      step(part.normals[at + 2] ?? 0),
      step(part.colors[at] ?? 0),
      step(part.colors[at + 1] ?? 0),
      step(part.colors[at + 2] ?? 0),
    ].join(",");
    let welded = keys.get(key);
    if (welded === undefined) {
      welded = out.positions.length / 3;
      keys.set(key, welded);
      for (let c = 0; c < 3; c += 1) {
        out.positions.push(part.positions[at + c] ?? 0);
        out.normals.push(part.normals[at + c] ?? 0);
        out.colors.push(part.colors[at + c] ?? 0);
      }
    }
    remap[index] = welded;
    out.indices.push(welded);
  }
  out.indices = withoutDegenerateTriangles(out, ZERO_AREA);
  return out;
}

/**
 * The runs tried on every part: the plain run; `Permissive` (it may collapse across colour and
 * normal seams, which a vertex-coloured CAD model has everywhere); `Prune` as well (small shells may
 * go; accepted only when the part keeps at least `PRUNE_MIN_SHARE` of its target, so it does not
 * vanish). Of the runs that reach the target, the one with the smallest error wins: a plain run held
 * back by seams reaches the target by collapsing whole shapes (a bench's legs), with a far larger
 * error than a permissive one. When none reaches it, the sloppy simplifier is the last resort
 * (positions only: it always reaches the target but ignores the topology).
 */
const SIMPLIFY_STEPS = [SIMPLIFY_FLAGS, ["Permissive"], ["Permissive", "Prune"]];
const PRUNE_MIN_SHARE = 0.25;

/** A part made of the vertices a simplified index list still uses (in first-use order). */
function partFromIndices(part, simplified) {
  const count = part.positions.length / 3;
  const [remap, unique] = MeshoptSimplifier.compactMesh(simplified);
  const out = {
    name: part.name,
    positions: new Array(unique * 3),
    normals: new Array(unique * 3),
    colors: new Array(unique * 3),
    indices: [...simplified],
  };
  for (let i = 0; i < count; i += 1) {
    const to = remap[i] ?? MISSING_VERTEX;
    if (to === MISSING_VERTEX) continue;
    for (let c = 0; c < 3; c += 1) {
      out.positions[to * 3 + c] = part.positions[i * 3 + c];
      out.normals[to * 3 + c] = part.normals[i * 3 + c];
      out.colors[to * 3 + c] = part.colors[i * 3 + c];
    }
  }
  return out;
}

/**
 * Simplify one welded part to at most `targetTriangles` (see `SIMPLIFY_STEPS`). A part at or below
 * the target is returned unchanged.
 * @param {import("./modelBake.mjs").BakedPart} part @param {number} targetTriangles
 * @returns {import("./modelBake.mjs").BakedPart}
 */
function simplifyWelded(part, targetTriangles) {
  if (part.indices.length / INDICES_PER_TRIANGLE <= targetTriangles) return part;
  const count = part.positions.length / 3;
  const attributes = new Float32Array(count * ATTRIBUTE_STRIDE);
  for (let i = 0; i < count; i += 1) {
    for (let c = 0; c < 3; c += 1) {
      attributes[i * ATTRIBUTE_STRIDE + c] = part.normals[i * 3 + c] ?? 0;
      attributes[i * ATTRIBUTE_STRIDE + 3 + c] = part.colors[i * 3 + c] ?? 0;
    }
  }
  const positions = Float32Array.from(part.positions);
  const targetIndices = Math.max(0, targetTriangles) * INDICES_PER_TRIANGLE;
  const weights = [
    SIMPLIFY_NORMAL_WEIGHT,
    SIMPLIFY_NORMAL_WEIGHT,
    SIMPLIFY_NORMAL_WEIGHT,
    SIMPLIFY_COLOR_WEIGHT,
    SIMPLIFY_COLOR_WEIGHT,
    SIMPLIFY_COLOR_WEIGHT,
  ];
  let best = null;
  let bestError = Infinity;
  for (const flags of SIMPLIFY_STEPS) {
    const [simplified, error] = MeshoptSimplifier.simplifyWithAttributes(
      Uint32Array.from(part.indices),
      positions,
      3,
      attributes,
      ATTRIBUTE_STRIDE,
      weights,
      null,
      targetIndices,
      SIMPLIFY_ERROR_LIMIT,
      flags,
    );
    const pruned = flags.includes("Prune");
    if (
      simplified.length <= targetIndices &&
      (!pruned || simplified.length >= targetIndices * PRUNE_MIN_SHARE) &&
      error < bestError
    ) {
      best = simplified;
      bestError = error;
    }
  }
  if (best) return partFromIndices(part, best);
  const [sloppy] = MeshoptSimplifier.simplifySloppy(
    Uint32Array.from(part.indices),
    positions,
    3,
    null,
    targetIndices,
    SIMPLIFY_ERROR_LIMIT,
  );
  return partFromIndices(part, sloppy);
}

/**
 * Each part's share of `maxTriangles`, in proportion to its own triangle count (rounded down), but
 * never below `MIN_PART_SHARE` (or the part's own count): tiny parts may push the sum a little
 * above the cap, which the retries of `simplifyBakedParts` take back from the big ones.
 * @param {readonly number[]} counts @param {number} maxTriangles @returns {number[]}
 */
export function triangleShares(counts, maxTriangles) {
  const total = counts.reduce((sum, value) => sum + value, 0);
  if (total <= maxTriangles) return [...counts];
  return counts.map((value) =>
    Math.min(value, Math.max(MIN_PART_SHARE, Math.floor((maxTriangles * value) / total))),
  );
}

/**
 * Bring baked parts down to at most `maxTriangles` together: each part is welded and simplified to
 * its share (in proportion to its triangle count). When the simplifier stops above a share, every
 * share shrinks by the overshoot and the run is repeated from the welded parts, a few times; the
 * result may still be above the cap, which the caller's cap check reports. Parts already within the
 * cap together are returned as they are (the same bytes as before simplification existed).
 * @param {readonly import("./modelBake.mjs").BakedPart[]} parts @param {number} maxTriangles
 * @returns {Promise<import("./modelBake.mjs").BakedPart[]>}
 */
export async function simplifyBakedParts(parts, maxTriangles) {
  if (triangleCount(parts) <= maxTriangles) return [...parts];
  await MeshoptSimplifier.ready;
  const welded = parts.map(weldPart);
  let budget = maxTriangles;
  let result = welded;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
    const shares = triangleShares(
      welded.map((part) => part.indices.length / INDICES_PER_TRIANGLE),
      budget,
    );
    result = welded.map((part, index) => simplifyWelded(part, shares[index] ?? 0));
    const total = triangleCount(result);
    if (total <= maxTriangles) break;
    budget = Math.floor(budget * (maxTriangles / total) * RETRY_MARGIN);
  }
  // A part the simplifier emptied is left out (a part spec's check runs on the unsimplified bake).
  return result.filter((part) => part.indices.length > 0);
}
