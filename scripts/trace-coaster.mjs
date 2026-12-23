/**
 * Traces the rail of the roller coaster (docs/adr/0024) out of its source model, so the train can run
 * on it: the middle rail is a tube swept along the track, and the middles of its rings are the points
 * of the way. Writes src/config/lunapark/coasterTrack.json: a closed loop of points in the frame of
 * the baked track (`fair-coaster-track`), evenly spaced, each with the direction that is up for the
 * train there (it points into the loop at its top). Run again after that manifest row changes.
 *
 *   node scripts/trace-coaster.mjs
 */
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import { format, resolveConfig } from "prettier";

import {
  bakeGlb,
  boundsOf,
  collectPrimitives,
  multiply,
  placementMatrix,
  readAccessor,
  readGlb,
} from "./lib/modelBake.mjs";
import { parseModelsManifest } from "./lib/manifestSchema.mjs";

const ROOT = process.cwd();
const MODEL = "fair-coaster-track";
const OUT = path.join(ROOT, "src", "config", "lunapark", "coasterTrack.json");
/** The materials of the middle rail and of the two running rails. */
const MIDDLE = "trilho_do_meio";
const RAILS = "trilho_da_lateral";
/** The middle rail is a five-sided tube, a running rail a four-sided one: four corners a side and segment. */
const MIDDLE_SIDES = 5;
const RAIL_SIDES = 4;
const POINTS = 240;
const DIGITS = 3;
/**
 * The train runs against the order the rail was swept in: out of the station (the one level stretch),
 * over the two hills and only then through the loop. The way starts where its first cart stands in
 * the station: this swept point.
 */
const STATION_POINT = 146;
/** Places looked at between two rings of a running rail. */
const RAIL_STEPS = 10;

const sub = (a, b) => a.map((value, c) => value - b[c]);
const add = (a, b) => a.map((value, c) => value + b[c]);
const scale = (a, by) => a.map((value) => value * by);
const dot = (a, b) => a.reduce((sum, value, c) => sum + value * b[c], 0);
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (a) => scale(a, 1 / (Math.hypot(...a) || 1));

const manifest = parseModelsManifest(
  JSON.parse(await readFile(path.join(ROOT, "src", "config", "models.manifest.json"), "utf8")),
);
const entry = manifest.models.find((row) => row.id === MODEL);
if (!entry) throw new Error(`No model "${MODEL}" in the manifest`);
const glb = await readFile(path.join(ROOT, "assets", "models", entry.pack, entry.source));
const doc = readGlb(glb);

// The shift of the bake (centring and grounding), from the two versions of its bounds.
const image = { width: 1, height: 1, channels: 4, data: new Uint8Array([255, 255, 255, 255]) };
const bake = (placed) =>
  boundsOf(
    bakeGlb({
      ...entry,
      ...(placed ? {} : { centerXZ: false, groundY: false, offset: [0, 0, 0] }),
      glb,
      recolor: {},
      remap: [],
      parts: [],
      autoGlass: false,
      loadImage: () => image,
    }),
  ).min;
const shift = sub(bake(true), bake(false));
const turn = placementMatrix(entry.scale, entry.yawDeg);

/** The rings' middles of the tubes of a material, one list per tube, in the baked frame. */
function tubes(material, sides) {
  const [found] = collectPrimitives(doc, [], {
    skipNonTriangles: true,
    stats: { skippedPrimitives: 0 },
  }).filter((primitive) => primitive.materialName === material);
  const m = multiply(turn, found.matrix);
  const { array, count } = readAccessor(doc, found.primitive.attributes.POSITION);
  const point = (i) => {
    const [x, y, z] = [array[i * 3], array[i * 3 + 1], array[i * 3 + 2]];
    return add(
      [0, 1, 2].map((r) => m[r] * x + m[4 + r] * y + m[8 + r] * z + m[12 + r]),
      shift,
    );
  };
  // A side of a segment is a quad: its first two corners lie on the ring the segment starts at.
  const perSegment = sides * 4;
  const lists = [];
  let current = [];
  for (let at = 0; at + perSegment <= count; at += perSegment) {
    let start = [0, 0, 0];
    let end = [0, 0, 0];
    for (let side = 0; side < sides; side += 1) {
      const quad = [0, 1, 2, 3].map((corner) => point(at + side * 4 + corner));
      start = add(start, add(quad[0], quad[1]));
      end = add(end, add(quad[2], quad[3]));
    }
    start = scale(start, 1 / (sides * 2));
    end = scale(end, 1 / (sides * 2));
    const last = current.at(-1);
    if (last && Math.hypot(...sub(last.end, start)) > 0.2) {
      lists.push(current);
      current = [];
    }
    current.push({ start, end });
  }
  lists.push(current);
  return lists.map((list) => list.map(({ start }) => start));
}

const [middle] = tubes(MIDDLE, MIDDLE_SIDES);
const rails = tubes(RAILS, RAIL_SIDES);
if (!middle || middle.length < POINTS / 4) throw new Error("the middle rail was not found");
if (rails.length !== 2) throw new Error(`${rails.length} running rails, expected 2`);

/** Catmull-Rom through a closed list, at `t` in 0..length. */
function smooth(list, t) {
  const n = list.length;
  const i = Math.floor(t);
  const f = t - i;
  const [a, b, c, d] = [-1, 0, 1, 2].map((o) => list[(((i + o) % n) + n) % n]);
  return a.map((_, k) => {
    const [p, q, r, s] = [a[k], b[k], c[k], d[k]];
    return (
      0.5 *
      (2 * q + (r - p) * f + (2 * p - 5 * q + 4 * r - s) * f * f + (3 * q - p - 3 * r + s) * f ** 3)
    );
  });
}

// Even spacing: walk the smooth curve in small steps and keep a point every `length / POINTS`.
const FINE = middle.length * 40;
const fine = Array.from({ length: FINE }, (_, i) => smooth(middle, (i * middle.length) / FINE));
const reach = [0];
for (let i = 1; i <= FINE; i += 1) {
  reach.push(reach[i - 1] + Math.hypot(...sub(fine[i % FINE], fine[i - 1])));
}
const length = reach[FINE];
const way = [];
let cursor = 0;
for (let k = 0; k < POINTS; k += 1) {
  const goal = (length * k) / POINTS;
  while (reach[cursor + 1] <= goal) cursor += 1;
  way.push(fine[cursor % FINE]);
}

/** The point of a rail nearest to `at`. */
function nearestOn(rail, at) {
  let best = rail[0];
  let distance = Infinity;
  for (let i = 0; i < rail.length * RAIL_STEPS; i += 1) {
    const point = smooth(rail, i / RAIL_STEPS);
    const away = Math.hypot(...sub(point, at));
    if (away < distance) [best, distance] = [point, away];
  }
  return best;
}

// Up: square to the way and to the line across the two running rails. Its sign is carried along the
// way from the first point, where up is up: at the top of the loop it really points down.
const ups = [];
for (const [k, at] of way.entries()) {
  const along = unit(sub(way[(k + 1) % POINTS], way[(k + POINTS - 1) % POINTS]));
  const [a, b] = rails.map((rail) => nearestOn(rail, at));
  const up = unit(cross(unit(sub(a, b)), along));
  ups.push(dot(up, ups[k - 1] ?? [0, 1, 0]) < 0 ? scale(up, -1) : up);
}
if (dot(ups[0], ups[POINTS - 1]) < 0) throw new Error("the way comes home upside down");

const fromStation = (list) =>
  list.map((_, k) => list[(STATION_POINT - k + POINTS) % POINTS] ?? list[0]);
const [points, upward] = [fromStation(way), fromStation(ups)];

const round = (values) => values.map((value) => Number(value.toFixed(DIGITS)));
const json = JSON.stringify({
  lengthM: Number(length.toFixed(DIGITS)),
  points: points.map(round),
  ups: upward.map(round),
});
await writeFile(OUT, await format(json, { ...(await resolveConfig(OUT)), filepath: OUT }));
const heights = way.map(([, y]) => y);
process.stdout.write(
  `${POINTS} points, ${length.toFixed(1)} m, height ${Math.min(...heights).toFixed(1)}..${Math.max(...heights).toFixed(1)} m\n`,
);
for (let k = 0; k < POINTS; k += 8) {
  process.stdout.write(`${k}: ${round(points[k]).join(" ")}  up ${round(upward[k]).join(" ")}\n`);
}
