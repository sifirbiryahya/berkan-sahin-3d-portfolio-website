/**
 * Simplification of a tiled part (docs/adr/0024, `glbAtlas.mjs`): welded, then reduced with
 * meshoptimizer with the normals and the texture coordinates in the error measure, so the pictures do
 * not swim. `meshoptimizer` is a dev dependency of the bake scripts; it never reaches the browser.
 */
import { MeshoptSimplifier } from "meshoptimizer/simplifier";

import { compactTiled } from "./glbAtlas.mjs";

const INDICES_PER_TRIANGLE = 3;
/** Normal (3) and texture coordinate (2) of a vertex, in the simplifier's attribute buffer. */
const ATTRIBUTE_STRIDE = 5;
/** meshoptimizer's attribute weights: a change of 1/weight over a distance d counts like a move of d. */
const WEIGHTS = [0.4, 0.4, 0.4, 1, 1];
/** Relative to the model's size; 1 means "reach the target count". */
const ERROR_LIMIT = 1;
const POSITION_STEPS = 1e5;
/** Vertices that agree to this many steps per unit in normal and UV are one (a finer split is noise). */
const ATTRIBUTE_STEPS = 500;
/**
 * The runs, from the most careful to the freest: hard edges and UV borders kept; borders crossed
 * inside one tile; loose pieces dropped as well (it may take a whole roof, so it comes last). The
 * first run that reaches the target wins.
 */
const RUNS = [[], ["Permissive"], ["Prune"], ["Permissive", "Prune"]];
/** A pruning run that leaves less than this share of the target has eaten the model. */
const PRUNE_MIN_SHARE = 0.25;
/** Merge the vertices the baked file cannot tell apart; the simplifier sees fewer false borders. */
export function weldTiled(part) {
  const first = new Map();
  const round = (value, steps) => Math.round(value * steps);
  const target = part.tileIndex.map((tile, i) => {
    const key = [
      tile,
      ...[0, 1, 2].map((c) => round(part.positions[i * 3 + c], POSITION_STEPS)),
      ...[0, 1, 2].map((c) => round(part.normals[i * 3 + c], ATTRIBUTE_STEPS)),
      ...[0, 1].map((c) => round(part.uvs[i * 2 + c], ATTRIBUTE_STEPS)),
    ].join(",");
    const known = first.get(key);
    if (known !== undefined) return known;
    first.set(key, i);
    return i;
  });
  const indices = [];
  for (let i = 0; i < part.indices.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((corner) => target[part.indices[i + corner]]);
    if (a !== b && b !== c && a !== c) indices.push(a, b, c);
  }
  return compactTiled({ ...part, indices });
}

/**
 * How many triangles each tile may keep of `target` together: the same number each, and what a small
 * tile does not need goes to the bigger ones. A sharing by size would crush the few large walls of a
 * booth to spare its hundreds of tiny bulbs.
 * @param {readonly number[]} counts triangles per tile @param {number} target @returns {number[]}
 */
export function tileShares(counts, target) {
  const shares = new Array(counts.length).fill(0);
  let left = target;
  const order = counts.map((_, index) => index).sort((a, b) => counts[a] - counts[b]);
  order.forEach((tile, done) => {
    shares[tile] = Math.min(counts[tile], Math.floor(left / (order.length - done)));
    left -= shares[tile];
  });
  return shares;
}

/** One meshoptimizer run over some of the part's triangles. */
function run(buffers, indices, targetTriangles, flags) {
  const [simplified, error] = MeshoptSimplifier.simplifyWithAttributes(
    Uint32Array.from(indices),
    buffers.positions,
    3,
    buffers.attributes,
    ATTRIBUTE_STRIDE,
    WEIGHTS,
    null,
    targetTriangles * INDICES_PER_TRIANGLE,
    ERROR_LIMIT,
    flags,
  );
  return { indices: [...simplified], error };
}

/**
 * Simplify a tiled part to at most `targetTriangles`. A permissive run may join corners across a UV
 * border, so it runs on the triangles of one tile at a time: no triangle ever mixes two tiles.
 * @param {import("./glbAtlas.mjs").TiledPart} source @param {number} targetTriangles
 * @returns {Promise<import("./glbAtlas.mjs").TiledPart>}
 */
export async function simplifyTiled(source, targetTriangles) {
  if (source.indices.length / INDICES_PER_TRIANGLE <= targetTriangles) return source;
  await MeshoptSimplifier.ready;
  const part = weldTiled(source);
  const count = part.tileIndex.length;
  const attributes = new Float32Array(count * ATTRIBUTE_STRIDE);
  for (let i = 0; i < count; i += 1) {
    for (let c = 0; c < 3; c += 1) attributes[i * ATTRIBUTE_STRIDE + c] = part.normals[i * 3 + c];
    for (let c = 0; c < 2; c += 1) attributes[i * ATTRIBUTE_STRIDE + 3 + c] = part.uvs[i * 2 + c];
  }
  const buffers = { positions: Float32Array.from(part.positions), attributes };
  let closest = null;
  for (const flags of RUNS) {
    let indices;
    if (flags.includes("Permissive")) {
      const byTile = new Map();
      for (let i = 0; i < part.indices.length; i += 3) {
        const tile = part.tileIndex[part.indices[i]];
        if (!byTile.has(tile)) byTile.set(tile, []);
        byTile.get(tile).push(part.indices[i], part.indices[i + 1], part.indices[i + 2]);
      }
      const groups = [...byTile.values()];
      const shares = tileShares(
        groups.map((own) => own.length / INDICES_PER_TRIANGLE),
        targetTriangles,
      );
      indices = groups.flatMap((own, at) =>
        own.length / INDICES_PER_TRIANGLE <= shares[at]
          ? own
          : run(buffers, own, shares[at], flags).indices,
      );
    } else {
      ({ indices } = run(buffers, part.indices, targetTriangles, flags));
    }
    const triangles = indices.length / INDICES_PER_TRIANGLE;
    const eaten = flags.includes("Prune") && triangles < targetTriangles * PRUNE_MIN_SHARE;
    if (triangles <= targetTriangles && !eaten) return compactTiled({ ...part, indices });
    if (!eaten && (!closest || indices.length < closest.length)) closest = indices;
  }
  // Nothing reached the target: the caller's cap check reports how close the best run came.
  return compactTiled({ ...part, indices: closest ?? part.indices });
}
