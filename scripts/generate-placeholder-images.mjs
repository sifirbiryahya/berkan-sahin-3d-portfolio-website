/**
 * Generates the gradient placeholder images that are still used (the interior backgrounds are
 * rendered from code now: see `npm run images:interiors` and scripts/render-interiors.mjs):
 *
 *   public/images/about/portrait.jpg                       800x1000 polaroid photo
 *
 * To replace one, copy a real image over the file with the same name. Run again with
 * `npm run images:placeholders` to reset them. Plain Node, so it works on Windows and macOS
 * (CLAUDE.md rule 12). `sharp` is a dev dependency used only here and in the render script.
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import sharp from "sharp";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ABOUT_DIR = path.join(ROOT, "public", "images", "about");

const PORTRAIT_SIZE = { width: 800, height: 1000 };
const JPEG_OPTIONS = { quality: 80, mozjpeg: true };

/** A neutral landscape (sky, sea, hill): the real photo replaces it; no person is invented. */
function portraitSvg() {
  const { width, height } = PORTRAIT_SIZE;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#1e3aba"/>
      <stop offset="0.55" stop-color="#f59e0b"/>
      <stop offset="1" stop-color="#7c2d12"/>
    </linearGradient>
    <radialGradient id="sun" cx="60%" cy="52%" r="30%">
      <stop offset="0" stop-color="#fde68a" stop-opacity="0.9"/>
      <stop offset="1" stop-color="#fde68a" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="100%" height="100%" fill="url(#sky)"/>
  <rect width="100%" height="100%" fill="url(#sun)"/>
  <path d="M0 ${height * 0.7} Q ${width * 0.3} ${height * 0.58} ${width * 0.55} ${height * 0.68} T ${width} ${height * 0.62} V ${height} H0 Z" fill="#0b1220" fill-opacity="0.85"/>
  <path d="M0 ${height * 0.82} Q ${width * 0.4} ${height * 0.74} ${width} ${height * 0.84} V ${height} H0 Z" fill="#0b1220"/>
</svg>`;
}

/** @param {string} svg @param {string} target */
async function writeJpeg(svg, target) {
  const buffer = await sharp(Buffer.from(svg)).jpeg(JPEG_OPTIONS).toBuffer();
  await writeFile(target, buffer);
  process.stdout.write(
    `wrote ${path.relative(ROOT, target)} (${Math.round(buffer.length / 1024)} KB)\n`,
  );
}

await mkdir(ABOUT_DIR, { recursive: true });

await writeJpeg(portraitSvg(), path.join(ABOUT_DIR, "portrait.jpg"));
