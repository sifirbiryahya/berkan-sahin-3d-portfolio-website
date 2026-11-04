/**
 * Turns the downloaded ambientCG packs (CC0 1.0) into the small WebP textures the scene uses:
 *
 *   raw-textures/<AssetId>/<AssetId>_1K-JPG_Color.jpg      (not committed, see .gitignore)
 *     -> public/textures/<name>-color.webp  (+ <name>-normal.webp)
 *
 * Download a pack with:  https://ambientcg.com/get?file=<AssetId>_1K-JPG.zip  and unzip it into
 * raw-textures/<AssetId>/. Normal maps use the OpenGL (NormalGL) convention three.js expects.
 * Plain Node with the existing `sharp` dev dependency, so it runs on Windows and macOS
 * (CLAUDE.md rule 12). Sources and licences: public/textures/LICENSES.md.
 *
 *   node scripts/build-textures.mjs
 */
import { mkdir, stat } from "node:fs/promises";
import path from "node:path";

import sharp from "sharp";

const ROOT = process.cwd();
const RAW_DIR = path.join(ROOT, "raw-textures");
const OUT_DIR = path.join(ROOT, "public", "textures");
const KB = 1024;

const COLOR_QUALITY = 80;
const NORMAL_QUALITY = 90;

/**
 * One entry per material. `width` is the output width in pixels; the height follows the source
 * aspect ratio (the paving stones are 2:1, the rest square).
 */
const MATERIALS = [
  { name: "paving", asset: "PavingStones150", width: 1024, normal: true },
  { name: "roof", asset: "RoofingTiles012B", width: 512, normal: true },
  { name: "rock", asset: "Rock030", width: 512, normal: true },
  { name: "plaster", asset: "Plaster001", width: 512, normal: false },
  { name: "planks", asset: "Planks037A", width: 512, normal: false },
];

/** @param {string} source @param {string} target @param {number} width @param {number} quality */
async function convert(source, target, width, quality) {
  await sharp(source)
    .resize({ width, withoutEnlargement: true })
    .webp({ quality, effort: 6 })
    .toFile(target);
  const { size } = await stat(target);
  process.stdout.write(`wrote ${path.relative(ROOT, target)} (${(size / KB).toFixed(0)} KB)\n`);
  return size;
}

await mkdir(OUT_DIR, { recursive: true });
let total = 0;
for (const { name, asset, width, normal } of MATERIALS) {
  const base = path.join(RAW_DIR, asset, `${asset}_1K-JPG`);
  total += await convert(
    `${base}_Color.jpg`,
    path.join(OUT_DIR, `${name}-color.webp`),
    width,
    COLOR_QUALITY,
  );
  if (normal) {
    total += await convert(
      `${base}_NormalGL.jpg`,
      path.join(OUT_DIR, `${name}-normal.webp`),
      width,
      NORMAL_QUALITY,
    );
  }
}
process.stdout.write(`total ${(total / KB).toFixed(0)} KB\n`);
