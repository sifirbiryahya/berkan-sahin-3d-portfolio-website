/**
 * The atlas half of `scripts/bake-models.mjs` (docs/adr/0022): bakes the manifest entries that have
 * an `atlas`, group by group. Reads the glTF sources (untrusted files: every path they name must stay
 * inside their own folder), checks UVs, simplifies to the triangle caps, lays the tiles out, moves
 * the UVs into their tiles and writes
 *
 *   <outDir>/<pack>/<id>.glb and <id>.low.glb   (position, normal, uv, indices; no material)
 *   <outDir>/atlas/<group>-color.webp, -normal.webp, -orm.webp, -color.low.webp
 *
 * The same sources, manifest and atlas config always give the same bytes.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import {
  atlasTriangleCount,
  bakeAtlasModel,
  innerRect,
  placeTiles,
  remapUvs,
  simplifyPart,
  writeAtlasGlb,
} from "./atlasBake.mjs";
import { composeAtlas, coverPicture, encodeWebp, recolorPicture } from "./atlasPack.mjs";
import { bakeGlbAtlasModel, placeTileUvs } from "./glbAtlas.mjs";
import { simplifyTiled } from "./glbSimplify.mjs";
import { assertTriangleCap, imageSourcesOf } from "./modelBake.mjs";

const ATLAS_DIR = "atlas";
const SIZE_DIGITS = 3;

/**
 * The extent of a part along x, y and z in metres (rounded to the millimetre): what the room layout
 * needs to know about a model without loading it.
 * @param {import("./atlasBake.mjs").AtlasPart} part
 */
function sizeOf(part) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < part.positions.length; i += 1) {
    const axis = i % 3;
    min[axis] = Math.min(min[axis], part.positions[i]);
    max[axis] = Math.max(max[axis], part.positions[i]);
  }
  const extent = (axis) => Number((max[axis] - min[axis]).toFixed(SIZE_DIGITS));
  return { width: extent(0), height: extent(1), depth: extent(2) };
}
const KB = 1024;

/**
 * Join a relative file name from an untrusted glTF to its folder; it may not leave the folder.
 * @param {string} directory @param {string} uri
 */
export function resolveInside(directory, uri) {
  const decoded = decodeURIComponent(uri);
  if (path.isAbsolute(decoded) || /^[a-z][a-z0-9+.-]*:/i.test(decoded)) {
    throw new Error(`"${uri}" is not a relative file name`);
  }
  const full = path.resolve(directory, decoded);
  const relative = path.relative(directory, full);
  if (relative === "" || relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error(`"${uri}" leaves the model's folder`);
  }
  return full;
}

/**
 * The files (below `public/models/atlas/`) an atlas group writes, with the edge of each picture.
 * Mirrors `atlasFiles` of src/config/modelAtlas.ts (a test keeps the two equal).
 * @param {string} name @param {{ sizes: Record<string, { color: number, normal: number, orm: number }> }} group
 * @returns {{ file: string, map: "color" | "normal" | "orm", size: number }[]}
 */
export function atlasFileList(name, group) {
  const { low, medium } = group.sizes;
  const files = [{ file: `${name}-color.webp`, map: "color", size: medium.color }];
  if (medium.orm > 0) files.push({ file: `${name}-orm.webp`, map: "orm", size: medium.orm });
  if (medium.normal > 0)
    files.push({ file: `${name}-normal.webp`, map: "normal", size: medium.normal });
  if (low.color !== medium.color) {
    files.push({ file: `${name}-color.low.webp`, map: "color", size: low.color });
  }
  return files;
}

/** A tile's edge in cells of the group's grid. */
function cellsOf(group, pixels) {
  return Math.max(1, Math.ceil(pixels / group.tile));
}

/**
 * Bake one row from a textured glTF (one material, external pictures: Poly Haven): it has one tile,
 * with its colour, normal and orm pictures.
 */
async function bakeGltfRow(entry, group, sourceFile) {
  const folder = path.dirname(sourceFile);
  const gltf = JSON.parse(await readFile(sourceFile, "utf8"));
  const bufferUri = gltf.buffers?.[0]?.uri;
  if (typeof bufferUri !== "string") throw new Error("the glTF buffer must be an external file");
  const bin = await readFile(resolveInside(folder, bufferUri));
  const { part, textures } = bakeAtlasModel({
    name: entry.id,
    gltf,
    bin,
    scale: entry.scale,
    yawDeg: entry.yawDeg,
    centerXZ: entry.centerXZ,
    groundY: entry.groundY,
    offset: entry.offset,
  });
  const files = Object.fromEntries(
    Object.entries(textures).map(([map, uri]) => [
      map,
      uri === null ? null : resolveInside(folder, uri),
    ]),
  );
  return {
    tiles: [{ key: entry.id, cells: (entry.atlas.tile ?? group.tile) / group.tile, files }],
    simplify: (target) => simplifyPart(part, target),
    place: (simplified, rects, reference) => remapUvs(simplified.uvs, rects[0], reference),
  };
}

/**
 * A cover that names no picture of the row would leave the writing it was meant to hide.
 * @param {readonly { material: string }[]} covers
 * @param {readonly { image: number | null, material: string }[]} tiles
 */
export function assertCoversUsed(covers, tiles) {
  const pictures = new Set(tiles.filter((tile) => tile.image !== null).map((t) => t.material));
  for (const { material } of covers) {
    if (!pictures.has(material)) {
      throw new Error(`covers: no material with a picture called "${material}"`);
    }
  }
}

/**
 * Bake one row from a GLB of several materials with embedded pictures (Sketchfab, docs/adr/0024):
 * one tile per colour picture (`atlas.tiles` sets its size by material, `atlas.covers` paints over
 * rectangles of it) and a one-cell swatch per
 * plain colour. Colour only.
 */
async function bakeGlbRow(entry, group, glb) {
  const covers = entry.atlas.covers ?? [];
  const { part, lowPart, tiles, clampedTriangles } = bakeGlbAtlasModel({
    name: entry.id,
    source: `${entry.pack}/${entry.source}`,
    glb,
    scale: entry.scale,
    yawDeg: entry.yawDeg,
    centerXZ: entry.centerXZ,
    groundY: entry.groundY,
    offset: entry.offset,
    recolor: entry.recolor,
    drop: entry.drop,
    keepNodes: entry.keepNodes,
    lowDrop: entry.lowDrop,
    // A repainted or covered picture is the row's own.
    ownPictures: Object.fromEntries(
      [...entry.remap, ...covers].flatMap(({ material }) =>
        material ? [[material, entry.id]] : [],
      ),
    ),
  });
  assertCoversUsed(covers, tiles);
  const pictures = new Map(imageSourcesOf(glb).map((source) => [source.index, source.bytes]));
  return {
    clampedTriangles,
    tiles: await Promise.all(
      tiles.map(async ({ key, image, color: plain, material }) => {
        if (image === null) return { key, cells: 1, files: { color: null }, color: plain };
        const bytes = pictures.get(image);
        if (!bytes) throw new Error(`picture ${image} is not embedded in the file`);
        const pixels = entry.atlas.tiles?.[material] ?? entry.atlas.tile ?? group.tile;
        const remap = entry.remap.filter((row) => !row.material || row.material === material);
        const over = covers.filter((cover) => cover.material === material);
        const covered = over.length > 0 ? await coverPicture(bytes, over) : bytes;
        const color = remap.length > 0 ? await recolorPicture(covered, pixels, remap) : covered;
        return { key, cells: cellsOf(group, pixels), files: { color } };
      }),
    ),
    simplify: (target) => simplifyTiled(part, target),
    simplifyLow: (target) => simplifyTiled(lowPart, target),
    place: (simplified, rects, reference) => placeTileUvs(simplified, rects, reference),
  };
}

/**
 * The tiles of a group, each once (rows baked from the same file share theirs; the largest size
 * asked for wins). A group with swatches is laid out from the largest tile down, so the small ones
 * fill the gaps; the others keep the order of the manifest.
 */
function groupTiles(baked) {
  const tiles = new Map();
  for (const item of baked) {
    for (const tile of item.tiles) {
      const known = tiles.get(tile.key);
      if (!known) tiles.set(tile.key, { ...tile, id: tile.key });
      else known.cells = Math.max(known.cells, tile.cells);
    }
  }
  const list = [...tiles.values()];
  if (list.some((tile) => tile.color)) list.sort((a, b) => b.cells - a.cells);
  return list;
}

/** The edge of the largest colour atlas of a group: the layout is made for it. */
function referenceSize(group) {
  return Math.max(group.sizes.low.color, group.sizes.medium.color, group.sizes.high.color);
}

/**
 * Bake every atlas group of the entries.
 * @param {object} options
 * @param {readonly any[]} options.entries manifest rows (defaults filled in) that have `atlas`
 * @param {any} options.config the parsed src/config/modelAtlas.json
 * @param {string} options.sourceDir assets/models
 * @param {string} options.outDir public/models
 * @param {(id: string, entry: any, glb: Uint8Array | null) => void} [options.check] called with `<pack>/<id>.glb` of every model and, for a GLB source, its bytes (the licence-row check); may throw
 * @returns {Promise<{ rows: any[], atlases: any[], written: Set<string>, failures: string[], totalBytes: number }>}
 */
export async function bakeAtlasGroups(options) {
  const { entries, config, sourceDir, outDir } = options;
  const rows = [];
  const atlases = [];
  const written = new Set();
  const failures = [];
  let totalBytes = 0;
  const write = async (file, bytes) => {
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, bytes);
    written.add(file);
    totalBytes += bytes.length;
  };

  const groupNames = [...new Set(entries.map((entry) => entry.atlas.group))];
  for (const groupName of groupNames) {
    const group = config.groups[groupName];
    const groupEntries = entries.filter((entry) => entry.atlas.group === groupName);
    const before = failures.length;
    if (!group) {
      failures.push(`${groupEntries[0].id}: unknown atlas group "${groupName}"`);
      continue;
    }
    const baked = [];
    for (const entry of groupEntries) {
      try {
        const sourceFile = path.join(sourceDir, entry.pack, ...entry.source.split("/"));
        const glb = sourceFile.endsWith(".glb") ? await readFile(sourceFile) : null;
        options.check?.(`${entry.pack}/${entry.id}.glb`, entry, glb);
        const row = glb
          ? await bakeGlbRow(entry, group, glb)
          : await bakeGltfRow(entry, group, sourceFile);
        const full = await row.simplify(entry.maxTriangles);
        assertTriangleCap([full], entry.maxTriangles);
        let low = null;
        if (entry.lowTriangles !== undefined) {
          low = await (row.simplifyLow ?? row.simplify)(entry.lowTriangles);
          assertTriangleCap([low], entry.lowTriangles);
        }
        baked.push({ entry, full, low, ...row });
      } catch (error) {
        failures.push(`${entry.id}: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    // A group with a failed model writes nothing: its tiles would not match the other files.
    if (failures.length > before) continue;

    try {
      const reference = referenceSize(group);
      const tiles = groupTiles(baked);
      const placements = placeTiles(tiles, reference / group.tile);
      const rectOf = new Map(
        placements.map((placement) => [
          placement.id,
          innerRect(placement, group.tile, group.padding),
        ]),
      );
      for (const item of baked) {
        const rects = item.tiles.map(({ key }) => rectOf.get(key));
        const place = (part) => ({ ...part, uvs: item.place(part, rects, reference) });
        const quantize = { quantize: item.entry.quantize === true };
        const fullBytes = writeAtlasGlb(place(item.full), quantize);
        await write(path.join(outDir, item.entry.pack, `${item.entry.id}.glb`), fullBytes);
        let lowBytes = null;
        if (item.low) {
          lowBytes = writeAtlasGlb(place(item.low), quantize);
          await write(path.join(outDir, item.entry.pack, `${item.entry.id}.low.glb`), lowBytes);
        }
        rows.push({
          id: item.entry.id,
          size: sizeOf(item.full),
          triangles: atlasTriangleCount(item.full),
          lowTriangles: item.low ? atlasTriangleCount(item.low) : null,
          kb: (fullBytes.length / KB).toFixed(1),
          lowKb: lowBytes ? (lowBytes.length / KB).toFixed(1) : null,
          clamped: item.clampedTriangles ?? 0,
        });
      }
      for (const { file, map, size } of atlasFileList(groupName, group)) {
        const pictures = tiles.map(({ files, color }, index) => ({
          placement: placements[index],
          file: files[map] ?? null,
          ...(color ? { color } : {}),
        }));
        const raw = await composeAtlas({
          tiles: pictures,
          layout: { tile: group.tile, padding: group.padding },
          referenceSize: reference,
          atlasSize: size,
          fill: config.fill[map],
        });
        const bytes = await encodeWebp(raw, size, config.quality[map]);
        await write(path.join(outDir, ATLAS_DIR, file), bytes);
        atlases.push({ file, size, kb: (bytes.length / KB).toFixed(1) });
      }
    } catch (error) {
      failures.push(
        `atlas ${groupName}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
  return { rows, atlases, written, failures, totalBytes };
}
