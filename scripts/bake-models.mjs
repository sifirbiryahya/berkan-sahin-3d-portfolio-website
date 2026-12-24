/**
 * Bakes the CC0 source models (assets/models/<pack>/, not served) into the small GLB files the
 * scene loads (public/models/<pack>/<id>.glb), as listed in src/config/models.manifest.json:
 *
 *   - every node transform is applied, then the manifest's scale and yaw;
 *   - every vertex gets its colour from the pack's palette texture (or the material colour), in
 *     linear space, times the manifest's gain / tint / recolour;
 *   - UVs, tangents, materials and textures are dropped: the file keeps POSITION, NORMAL, COLOR_0
 *     and indices, with named parts as named nodes;
 *   - a model above its triangle cap is welded and simplified (scripts/lib/modelSimplify.mjs), and a
 *     `lowTriangles` row also gets a `<id>.low.glb` for the low tier (docs/adr/0023);
 *   - a source that carries its credits in `asset.extras` (Sketchfab, CC BY 4.0) must have a
 *     LICENSES.md row naming its author and source link; the credits are written to
 *     src/content/modelCredits.json for the site's "3D model kaynakları" page.
 *
 * Entries with an `atlas` (textured Poly Haven models, docs/adr/0022) take a second path: their UVs
 * are kept, their pictures are packed into one atlas set per group (public/models/atlas/) and the
 * GLB keeps POSITION, NORMAL, TEXCOORD_0 and indices (scripts/lib/atlasRun.mjs). A textured Sketchfab
 * GLB takes the same path with its colour pictures only, one tile each (docs/adr/0024).
 *
 * The same sources and manifest always give the same bytes. A model above its triangle cap, a
 * missing source or a model without a row in public/models/LICENSES.md fails the run.
 *
 * Plain Node with the existing `sharp` dev dependency (PNG decode only), so it runs on Windows and
 * macOS (CLAUDE.md rule 12).
 *
 *   npm run models:bake
 *   npm run models:bake -- --pack sketchfab-lunapark   (one pack only, while its rows are tuned: the
 *                                                       credits and the stale files wait for a full run)
 */
import { mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";

import { format, resolveConfig } from "prettier";
import sharp from "sharp";

import { bakeAtlasGroups, resolveInside } from "./lib/atlasRun.mjs";
import { parseModelsManifest } from "./lib/manifestSchema.mjs";
import {
  assertTriangleCap,
  bakeGlb,
  bakeWithoutFine,
  boundsOf,
  glbCredits,
  imageSourcesOf,
  splitAuthor,
  triangleCount,
  writeGlb,
  ZERO_AREA,
} from "./lib/modelBake.mjs";
import { simplifyBakedParts } from "./lib/modelSimplify.mjs";

const ROOT = process.cwd();
const { values: flags } = parseArgs({ options: { pack: { type: "string" } } });
const MANIFEST = path.join(ROOT, "src", "config", "models.manifest.json");
const ATLAS_CONFIG = path.join(ROOT, "src", "config", "modelAtlas.json");
const SOURCE_DIR = path.join(ROOT, "assets", "models");
const OUT_DIR = path.join(ROOT, "public", "models");
const LICENSES = path.join(OUT_DIR, "LICENSES.md");
const BOUNDS_FILE = path.join(ROOT, "src", "config", "modelBounds.json");
const CREDITS_FILE = path.join(ROOT, "src", "content", "modelCredits.json");
/** The licence every credited source must carry (its `asset.extras.license` starts with it). */
const CREDITED_LICENCE = "CC-BY-4.0";
/**
 * Embedded pictures (Sketchfab's photo textures) are read at most this many pixels wide or high: the
 * bake samples one colour per vertex, so a smaller picture is a cheap low-pass filter (fabric weave
 * and brushed-metal noise average out instead of speckling the vertices). External pictures (Kenney's
 * colormaps, one texel per colour) are read at full size.
 */
const EMBEDDED_IMAGE_MAX = 256;
const KB = 1024;
const METRE_DIGITS = 2;

/**
 * @param {string | Uint8Array} input a file, or the bytes of an embedded picture (made smaller)
 * @returns {Promise<{ width: number, height: number, channels: number, data: Uint8Array }>}
 */
async function decodeImage(input) {
  const image =
    typeof input === "string"
      ? sharp(input)
      : sharp(Buffer.from(input)).resize(EMBEDDED_IMAGE_MAX, EMBEDDED_IMAGE_MAX, {
          fit: "inside",
          withoutEnlargement: true,
        });
  const { data, info } = await image.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, channels: info.channels, data };
}

/** The bounds of baked parts as text, in metres: "min x,y,z .. max x,y,z". */
function boundsText(parts) {
  const { min, max } = boundsOf(parts);
  const point = (values) => values.map((value) => value.toFixed(METRE_DIGITS)).join(",");
  return `${point(min)} .. ${point(max)}`;
}

// Validated before any of its fields is used in a path (the rows come back with the defaults filled in).
const manifest = parseModelsManifest(JSON.parse(await readFile(MANIFEST, "utf8")));
const licenses = await readFile(LICENSES, "utf8");
/** The credits of the sources that carry them, by source link, in manifest order. */
const credits = new Map();
const failures = [];
const rows = [];
const written = new Set();
let totalBytes = 0;
const seenIds = new Set();

/**
 * Check the LICENSES.md row of a baked file (CLAUDE.md rule 14) and note the credits its source
 * carries: a CC BY model's row must name the author and the source link the file itself names.
 * @param {string} file `<pack>/<id>.glb` @param {string} id
 * @param {Uint8Array | null} glb the source when it is a GLB
 * @param {string | undefined} licence the manifest row's licence: one that asks for credit needs a source that names it
 */
function credit(file, id, glb, licence) {
  const row = licenses.split("\n").find((line) => line.includes(file));
  if (!row) throw new Error("no row in public/models/LICENSES.md (CLAUDE.md rule 14)");
  const found = glb ? glbCredits(glb) : null;
  if (!found) {
    if (licence?.toLowerCase().startsWith(CREDITED_LICENCE.toLowerCase())) {
      throw new Error(
        "the licence asks for credit, but the source file names no author and source",
      );
    }
    return;
  }
  if (!row.includes(found.author)) {
    throw new Error(`the LICENSES.md row does not name the author "${found.author}"`);
  }
  if (!found.title) throw new Error("the source names no title to credit");
  if (!found.license.startsWith(CREDITED_LICENCE)) {
    throw new Error(`the source's licence is "${found.license}", not ${CREDITED_LICENCE}`);
  }
  if (!row.includes(found.source)) {
    throw new Error(`the LICENSES.md row does not link the source ${found.source}`);
  }
  const known = credits.get(found.source);
  if (known) {
    known.ids.push(id);
    return;
  }
  const author = splitAuthor(found.author);
  credits.set(found.source, {
    title: found.title,
    author: author.name,
    authorUrl: author.url,
    source: found.source,
    license: found.license,
    ids: [id],
  });
}

const atlasEntries = [];
const wanted = manifest.models.filter((entry) => !flags.pack || entry.pack === flags.pack);
if (wanted.length === 0) throw new Error(`No model of the pack "${flags.pack}" in the manifest`);
for (const entry of wanted) {
  if (entry.atlas) {
    if (seenIds.has(entry.id)) failures.push(`${entry.id}: duplicate id`);
    seenIds.add(entry.id);
    atlasEntries.push(entry);
    continue;
  }
  const outFile = path.join(OUT_DIR, entry.pack, `${entry.id}.glb`);
  try {
    if (seenIds.has(entry.id)) throw new Error("duplicate id");
    seenIds.add(entry.id);
    const sourceFile = path.join(SOURCE_DIR, entry.pack, entry.source);
    const glb = await readFile(sourceFile);
    const images = new Map();
    for (const source of imageSourcesOf(glb)) {
      // The glTF names its pictures: they must stay inside the model's folder.
      const input =
        source.uri === undefined
          ? (source.bytes ?? new Uint8Array(0))
          : resolveInside(path.dirname(sourceFile), source.uri);
      images.set(source.index, await decodeImage(input));
    }
    const stats = {};
    const bakeOptions = {
      glb,
      scale: entry.scale,
      yawDeg: entry.yawDeg,
      centerXZ: entry.centerXZ,
      groundY: entry.groundY,
      offset: entry.offset,
      gain: entry.gain,
      tint: entry.tint,
      remap: entry.remap ?? [],
      recolor: entry.recolor ?? {},
      parts: entry.parts ?? [],
      drop: entry.drop,
      keepNodes: entry.keepNodes,
      autoGlass: entry.autoGlass,
      stats,
      loadImage: (uri, index) => {
        const image = images.get(index);
        if (!image) throw new Error(`image ${index} (${uri ?? "embedded"}) was not decoded`);
        return image;
      },
    };
    let baked = bakeGlb(bakeOptions);
    if (triangleCount(baked) > entry.maxTriangles || entry.lowTriangles !== undefined) {
      // It will be simplified: keep the real sliver triangles, or they leave cracks (ZERO_AREA).
      baked = bakeGlb({ ...bakeOptions, minDoubledArea: ZERO_AREA });
    }
    const parts = await simplifyBakedParts(baked, entry.maxTriangles);
    assertTriangleCap(parts, entry.maxTriangles);
    let low = null;
    if (entry.lowTriangles !== undefined) {
      // The low version may thicken thin parts (under a pixel on a phone): it is baked anew then.
      const lowOptions = {
        ...bakeOptions,
        thicken: entry.lowThicken,
        minDoubledArea: ZERO_AREA,
      };
      const source = entry.lowDrop
        ? bakeWithoutFine(lowOptions, entry.lowDrop)
        : entry.lowThicken
          ? bakeGlb(lowOptions)
          : baked;
      low = await simplifyBakedParts(source, entry.lowTriangles);
    }
    if (low) assertTriangleCap(low, entry.lowTriangles);
    const triangles = triangleCount(parts);
    credit(`${entry.pack}/${entry.id}.glb`, entry.id, glb, entry.licence);
    const bytes = writeGlb(parts, { quantize: entry.quantize });
    await mkdir(path.dirname(outFile), { recursive: true });
    await writeFile(outFile, bytes);
    written.add(outFile);
    totalBytes += bytes.length;
    let lowBytes = null;
    if (low) {
      lowBytes = writeGlb(low, { quantize: entry.quantize });
      const lowFile = path.join(OUT_DIR, entry.pack, `${entry.id}.low.glb`);
      await writeFile(lowFile, lowBytes);
      written.add(lowFile);
      totalBytes += lowBytes.length;
    }
    const { min, max } = boundsOf(parts);
    const size = max.map((value, axis) => (value - (min[axis] ?? 0)).toFixed(METRE_DIGITS));
    rows.push({
      id: entry.id,
      triangles,
      kb: (bytes.length / KB).toFixed(1),
      size: size.join(" x "),
      simplified: parts !== baked && triangleCount(baked) > entry.maxTriangles,
      source: stats.sourceTriangles,
      low: low ? triangleCount(low) : null,
      lowKb: lowBytes ? (lowBytes.length / KB).toFixed(1) : null,
      parts: parts.map((part) => part.name).join(","),
      bounds: boundsText(parts),
      skipped: stats.skippedPrimitives,
      dropped: stats.droppedTriangles,
    });
  } catch (error) {
    failures.push(`${entry.id}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

let atlasResult = null;
if (atlasEntries.length > 0) {
  atlasResult = await bakeAtlasGroups({
    entries: atlasEntries,
    config: JSON.parse(await readFile(ATLAS_CONFIG, "utf8")),
    sourceDir: SOURCE_DIR,
    outDir: OUT_DIR,
    check: (file, entry, glb) => credit(file, entry.id, glb, entry.licence),
  });
  // The size of every atlas model, for the pure layout code (src/config/modelBounds.ts).
  if (atlasResult.failures.length === 0 && !flags.pack) {
    const bounds = Object.fromEntries(atlasResult.rows.map((row) => [row.id, row.size]));
    await writeFile(
      BOUNDS_FILE,
      `${JSON.stringify(bounds, null, 2)}
`,
    );
  }
  for (const file of atlasResult.written) written.add(file);
  totalBytes += atlasResult.totalBytes;
  failures.push(...atlasResult.failures);
}

// The credits the site shows (src/content/modelCredits.ts validates them; a test compares LICENSES.md).
if (failures.length === 0 && !flags.pack) {
  // Formatted by Prettier (a dev dependency), so `format:check` and the commit hook leave it alone.
  const json = JSON.stringify([...credits.values()], null, 2);
  const options = (await resolveConfig(CREDITS_FILE)) ?? {};
  await writeFile(CREDITS_FILE, await format(json, { ...options, filepath: CREDITS_FILE }));
}

// Files of models that are no longer in the manifest do not stay behind.
for (const pack of await readdir(OUT_DIR, { withFileTypes: true })) {
  if (!pack.isDirectory() || flags.pack) continue;
  for (const file of await readdir(path.join(OUT_DIR, pack.name))) {
    const full = path.join(OUT_DIR, pack.name, file);
    if (/\.(glb|webp)$/.test(file) && !written.has(full) && failures.length === 0) {
      await rm(full);
      process.stdout.write(`removed ${path.relative(ROOT, full)} (not in the manifest)\n`);
    }
  }
}

const pad = (value, width) => String(value).padEnd(width);
process.stdout.write(`${pad("id", 28)}${pad("triangles", 11)}${pad("KB", 8)}size (m)\n`);
for (const row of rows) {
  process.stdout.write(`${pad(row.id, 28)}${pad(row.triangles, 11)}${pad(row.kb, 8)}${row.size}\n`);
}
// The simplified models: what came in, what went out, and where they stand (to set their scale).
const simplified = rows.filter((row) => row.simplified || row.low !== null);
if (simplified.length > 0) {
  process.stdout.write(
    `\n${pad("simplified model", 28)}${pad("source", 9)}${pad("full/low", 12)}${pad("KB full/low", 14)}` +
      `${pad("parts", 18)}${pad("skipped/dropped", 17)}bounds (m)\n`,
  );
  for (const row of simplified) {
    process.stdout.write(
      `${pad(row.id, 28)}${pad(row.source, 9)}${pad(`${row.triangles}/${row.low ?? "-"}`, 12)}` +
        `${pad(`${row.kb}/${row.lowKb ?? "-"}`, 14)}${pad(row.parts, 18)}` +
        `${pad(`${row.skipped}/${row.dropped}`, 17)}${row.bounds}\n`,
    );
  }
}
if (atlasResult) {
  process.stdout.write(
    `\n${pad("atlas model", 28)}${pad("triangles (full/low)", 22)}${pad("KB (full/low)", 14)}size (m)\n`,
  );
  for (const row of atlasResult.rows) {
    const triangles = `${row.triangles}/${row.lowTriangles ?? "-"}`;
    const clamped = row.clamped > 0 ? `  (${row.clamped} triangles past their picture)` : "";
    process.stdout.write(
      `${pad(row.id, 28)}${pad(triangles, 22)}${pad(`${row.kb}/${row.lowKb ?? "-"}`, 14)}` +
        `${row.size.width} x ${row.size.height} x ${row.size.depth}${clamped}\n`,
    );
  }
  process.stdout.write(`\n${pad("atlas file", 28)}${pad("size", 22)}KB\n`);
  for (const atlas of atlasResult.atlases) {
    process.stdout.write(`${pad(atlas.file, 28)}${pad(`${atlas.size}px`, 22)}${atlas.kb}\n`);
  }
}
const sourceBytes = await directoryBytes(SOURCE_DIR);
process.stdout.write(
  `\n${rows.length + (atlasResult?.rows.length ?? 0)} models, ${(totalBytes / KB).toFixed(1)} KB baked ` +
    `(sources in assets/models: ${(sourceBytes / KB).toFixed(0)} KB, not served)\n`,
);

if (failures.length > 0) {
  process.stderr.write(`\n${failures.length} model(s) failed:\n  ${failures.join("\n  ")}\n`);
  process.exitCode = 1;
}

/** Total size of the files under a directory. @param {string} directory @returns {Promise<number>} */
async function directoryBytes(directory) {
  let total = 0;
  for (const item of await readdir(directory, { withFileTypes: true })) {
    const full = path.join(directory, item.name);
    total += item.isDirectory() ? await directoryBytes(full) : (await stat(full)).size;
  }
  return total;
}
