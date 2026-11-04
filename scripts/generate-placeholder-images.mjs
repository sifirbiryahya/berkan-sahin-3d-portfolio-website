/**
 * Generates the gradient placeholder images used until real artwork exists:
 *
 *   public/images/interiors/{about,cv,posts,contact}.jpg   1920x1080 interior backgrounds
 *   public/images/about/portrait.jpg                       800x1000 polaroid photo
 *   public/images/posts/<slug>.jpg                         1200x675 sample post covers
 *
 * To replace one, copy a real image over the file with the same name (see the README next to
 * the interiors). Run again with `npm run images:placeholders` to reset them. Plain Node, so it
 * works on Windows and macOS (CLAUDE.md rule 12). `sharp` is a dev dependency used only here.
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import sharp from "sharp";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const INTERIOR_DIR = path.join(ROOT, "public", "images", "interiors");
const ABOUT_DIR = path.join(ROOT, "public", "images", "about");
const POSTS_DIR = path.join(ROOT, "public", "images", "posts");

const INTERIOR_SIZE = { width: 1920, height: 1080 };
const PORTRAIT_SIZE = { width: 800, height: 1000 };
const JPEG_OPTIONS = { quality: 80, mozjpeg: true };

/** Palette from docs/BRIEF.md plus warm wood tones for the room feel. */
const BASE = "#16213a";
const WOOD = "#4a2c17";

/**
 * Each room gets its own light: a warm lamp glow, a cool window glow, and a floor shade.
 * Positions are percentages of the canvas.
 */
const INTERIORS = [
  {
    file: "about.jpg",
    lamp: { x: 18, y: 28, color: "#f59e0b", radius: 57 },
    window: { x: 72, y: 30, color: "#3b82f6", radius: 45 },
    floor: "#7c2d12",
  },
  {
    file: "cv.jpg",
    lamp: { x: 82, y: 40, color: "#f59e0b", radius: 45 },
    window: { x: 50, y: 22, color: "#60a5fa", radius: 39 },
    floor: "#78350f",
  },
  {
    file: "posts.jpg",
    lamp: { x: 30, y: 36, color: "#fbbf24", radius: 51 },
    window: { x: 80, y: 26, color: "#2563eb", radius: 42 },
    floor: "#7f1d1d",
  },
  {
    file: "contact.jpg",
    lamp: { x: 60, y: 24, color: "#f59e0b", radius: 54 },
    window: { x: 20, y: 34, color: "#38bdf8", radius: 42 },
    floor: "#92400e",
  },
];

const FLOOR_START_PERCENT = 62;
const LAMP_OPACITY = 0.9;
const WINDOW_OPACITY = 0.75;
const FLOOR_OPACITY = 0.9;

/** @param {{x:number,y:number,color:string,radius:number}} light @param {string} id @param {number} opacity */
function glow(light, id, opacity) {
  return `<radialGradient id="${id}" cx="${light.x}%" cy="${light.y}%" r="${light.radius}%">
      <stop offset="0" stop-color="${light.color}" stop-opacity="${opacity}"/>
      <stop offset="1" stop-color="${light.color}" stop-opacity="0"/>
    </radialGradient>`;
}

/** @param {typeof INTERIORS[number]} room */
function interiorSvg(room) {
  const { width, height } = INTERIOR_SIZE;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs>
    <linearGradient id="wall" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${BASE}"/>
      <stop offset="1" stop-color="${WOOD}"/>
    </linearGradient>
    <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${room.floor}" stop-opacity="0"/>
      <stop offset="1" stop-color="${room.floor}" stop-opacity="${FLOOR_OPACITY}"/>
    </linearGradient>
    ${glow(room.lamp, "lamp", LAMP_OPACITY)}
    ${glow(room.window, "window", WINDOW_OPACITY)}
  </defs>
  <rect width="100%" height="100%" fill="url(#wall)"/>
  <rect y="${(height * FLOOR_START_PERCENT) / 100}" width="100%" height="${(height * (100 - FLOOR_START_PERCENT)) / 100}" fill="url(#floor)"/>
  <rect width="100%" height="100%" fill="url(#window)"/>
  <rect width="100%" height="100%" fill="url(#lamp)"/>
</svg>`;
}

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

/**
 * One scenic gradient per sample post (sky, sun, two hill layers). `slug` matches the file name of
 * src/content/posts/<slug>.mdx; the real cover replaces it by copying over the same file name.
 */
const POST_COVERS = [
  {
    slug: "yeni-bir-baslangic",
    sky: ["#1e3aba", "#f59e0b"],
    sun: { x: 70, y: 55 },
    hill: "#0b1220",
  },
  { slug: "doga-ve-insan", sky: ["#0e7490", "#10b981"], sun: { x: 30, y: 40 }, hill: "#064e3b" },
  {
    slug: "teknoloji-ve-gelecek",
    sky: ["#4c1d95", "#1e3aba"],
    sun: { x: 60, y: 35 },
    hill: "#0a1340",
  },
  {
    slug: "daglarin-ardindaki-ufuk",
    sky: ["#1e3a8a", "#93c5fd"],
    sun: { x: 25, y: 50 },
    hill: "#1e293b",
  },
  {
    slug: "kitap-kahve-ve-yavas-aksamlar",
    sky: ["#78350f", "#fbbf24"],
    sun: { x: 78, y: 30 },
    hill: "#3b1d0a",
  },
  {
    slug: "gun-batiminda-dusunceler",
    sky: ["#7c2d12", "#f59e0b"],
    sun: { x: 50, y: 62 },
    hill: "#2a0f08",
  },
];

const POST_COVER_SIZE = { width: 1200, height: 675 };
const SUN_OPACITY = 0.9;
const SUN_RADIUS_PERCENT = 28;
const FAR_HILL_LINE = 0.68;
const NEAR_HILL_LINE = 0.82;
const FAR_HILL_OPACITY = 0.8;

/** @param {typeof POST_COVERS[number]} cover */
function postCoverSvg(cover) {
  const { width, height } = POST_COVER_SIZE;
  const [top, bottom] = cover.sky;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${top}"/>
      <stop offset="1" stop-color="${bottom}"/>
    </linearGradient>
    <radialGradient id="sun" cx="${cover.sun.x}%" cy="${cover.sun.y}%" r="${SUN_RADIUS_PERCENT}%">
      <stop offset="0" stop-color="#fde68a" stop-opacity="${SUN_OPACITY}"/>
      <stop offset="1" stop-color="#fde68a" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="100%" height="100%" fill="url(#sky)"/>
  <rect width="100%" height="100%" fill="url(#sun)"/>
  <path d="M0 ${height * FAR_HILL_LINE} Q ${width * 0.3} ${height * (FAR_HILL_LINE - 0.14)} ${width * 0.55} ${height * (FAR_HILL_LINE - 0.02)} T ${width} ${height * (FAR_HILL_LINE - 0.08)} V ${height} H0 Z" fill="${cover.hill}" fill-opacity="${FAR_HILL_OPACITY}"/>
  <path d="M0 ${height * NEAR_HILL_LINE} Q ${width * 0.4} ${height * (NEAR_HILL_LINE - 0.1)} ${width} ${height * (NEAR_HILL_LINE + 0.02)} V ${height} H0 Z" fill="${cover.hill}"/>
</svg>`;
}

await mkdir(INTERIOR_DIR, { recursive: true });
await mkdir(ABOUT_DIR, { recursive: true });
await mkdir(POSTS_DIR, { recursive: true });

for (const room of INTERIORS) {
  await writeJpeg(interiorSvg(room), path.join(INTERIOR_DIR, room.file));
}
await writeJpeg(portraitSvg(), path.join(ABOUT_DIR, "portrait.jpg"));
for (const cover of POST_COVERS) {
  await writeJpeg(postCoverSvg(cover), path.join(POSTS_DIR, `${cover.slug}.jpg`));
}
