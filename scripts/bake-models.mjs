/**
 * Bakes the CC0 source models (assets/models/<pack>/, not served) into the small GLB files the
 * scene loads (public/models/<pack>/<id>.glb), as listed in src/config/models.manifest.json:
 *
 *   - every node transform is applied, then the manifest's scale and yaw;
 *   - every vertex gets its colour from the pack's palette texture (or the material colour), in
 *     linear space, times the manifest's gain / tint / recolour;
 *   - UVs, tangents, materials and textures are dropped: the file keeps POSITION, NORMAL, COLOR_0
 *     and indices, with named parts as named nodes.
 *
 * Entries with an `atlas` (textured Poly Haven models, docs/adr/0022) take a second path: their UVs
 * are kept, their pictures are packed into one atlas set per group (public/models/atlas/) and the
 * GLB keeps POSITION, NORMAL, TEXCOORD_0 and indices (scripts/lib/atlasRun.mjs).
 *
 * The same sources and manifest always give the same bytes. A model above its triangle cap, a
 * missing source or a model without a row in public/models/LICENSES.md fails the run.
 *
 * Plain Node with the existing `sharp` dev dependency (PNG decode only), so it runs on Windows and
 * macOS (CLAUDE.md rule 12).
 *
 *   npm run models:bake
 */
import { mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";

import sharp from "sharp";

import { bakeAtlasGroups, resolveInside } from "./lib/atlasRun.mjs";
import { parseModelsManifest } from "./lib/manifestSchema.mjs";
import {
  assertTriangleCap,
  bakeGlb,
  boundsOf,
  imageUrisOf,
  triangleCount,
  writeGlb,
} from "./lib/modelBake.mjs";

const ROOT = process.cwd();
const MANIFEST = path.join(ROOT, "src", "config", "models.manifest.json");
const ATLAS_CONFIG = path.join(ROOT, "src", "config", "modelAtlas.json");
const SOURCE_DIR = path.join(ROOT, "assets", "models");
const OUT_DIR = path.join(ROOT, "public", "models");
const LICENSES = path.join(OUT_DIR, "LICENSES.md");
const BOUNDS_FILE = path.join(ROOT, "src", "config", "modelBounds.json");
const KB = 1024;
const METRE_DIGITS = 2;

/** @param {string} file @returns {Promise<{ width: number, height: number, channels: number, data: Uint8Array }>} */
async function decodeImage(file) {
  const { data, info } = await sharp(file)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, channels: info.channels, data };
}

// Validated before any of its fields is used in a path (the rows come back with the defaults filled in).
const manifest = parseModelsManifest(JSON.parse(await readFile(MANIFEST, "utf8")));
const licenses = await readFile(LICENSES, "utf8");
const failures = [];
const rows = [];
const written = new Set();
let totalBytes = 0;
const seenIds = new Set();

const atlasEntries = [];
for (const entry of manifest.models) {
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
    for (const uri of imageUrisOf(glb)) {
      // The glTF names its pictures: they must stay inside the model's folder.
      images.set(uri, await decodeImage(resolveInside(path.dirname(sourceFile), uri)));
    }
    const parts = bakeGlb({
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
      loadImage: (uri) => {
        const image = images.get(uri ?? "");
        if (!image) throw new Error(`image "${uri}" was not decoded`);
        return image;
      },
    });
    assertTriangleCap(parts, entry.maxTriangles);
    const triangles = triangleCount(parts);
    if (!licenses.includes(`${entry.pack}/${entry.id}.glb`)) {
      throw new Error("no row in public/models/LICENSES.md (CLAUDE.md rule 14)");
    }
    const bytes = writeGlb(parts);
    await mkdir(path.dirname(outFile), { recursive: true });
    await writeFile(outFile, bytes);
    written.add(outFile);
    totalBytes += bytes.length;
    const { min, max } = boundsOf(parts);
    const size = max.map((value, axis) => (value - (min[axis] ?? 0)).toFixed(METRE_DIGITS));
    rows.push({
      id: entry.id,
      triangles,
      kb: (bytes.length / KB).toFixed(1),
      size: size.join(" x "),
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
    check: (file) => {
      if (!licenses.includes(file)) {
        throw new Error("no row in public/models/LICENSES.md (CLAUDE.md rule 14)");
      }
    },
  });
  // The size of every atlas model, for the pure layout code (src/config/modelBounds.ts).
  if (atlasResult.failures.length === 0) {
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

// Files of models that are no longer in the manifest do not stay behind.
for (const pack of await readdir(OUT_DIR, { withFileTypes: true })) {
  if (!pack.isDirectory()) continue;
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
if (atlasResult) {
  process.stdout.write(
    `\n${pad("atlas model", 28)}${pad("triangles (full/low)", 22)}KB (full/low)\n`,
  );
  for (const row of atlasResult.rows) {
    const triangles = `${row.triangles}/${row.lowTriangles ?? "-"}`;
    process.stdout.write(`${pad(row.id, 28)}${pad(triangles, 22)}${row.kb}/${row.lowKb ?? "-"}\n`);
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
