/**
 * Renders the four interior page backgrounds from code (stage 8B, docs/adr/0011):
 *
 *   public/images/interiors/{about,cv,posts,contact}.webp   2400x1350, 16:9
 *
 * The rooms are procedural three.js scenes (src/three/builders/createRoom.ts, presets in
 * src/config/rooms.ts). This script serves the render page tools/interiors/index.html with Vite,
 * opens it in headless Chromium on a software GL driver (SwiftShader, so the pictures do not depend
 * on the machine's GPU), screenshots the canvas and encodes it with sharp. Plain Node, so it works
 * on Windows and macOS (CLAUDE.md rule 12); `vite`, `sharp` and Playwright are existing dev
 * dependencies. Nothing here is part of the Next build.
 *
 * Prerequisite (once per machine): Playwright's Chromium must be installed with
 *
 *   npx playwright install chromium
 *
 * The page may only load from the local Vite server; any other request is aborted.
 *
 *   node scripts/render-interiors.mjs [--room about|cv|posts|contact] [--gpu] [--png <dir>]
 *       [--max-kb 300]
 *
 * --room  render one room only (default: all four)
 * --gpu   use the machine's GPU instead of SwiftShader (fast, for iterating on the look)
 * --png   also write the lossless screenshots to <dir> (to look at them before encoding)
 * --max-kb  size target per file in KB (the quality is lowered until it fits; default 300)
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "@playwright/test";
import sharp from "sharp";
import { createServer } from "vite";

function toPosix(file) {
  return file.split(path.sep).join("/");
}

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUTPUT_DIR = path.join(ROOT, "public", "images", "interiors");
const ROOMS = ["about", "cv", "posts", "contact"];

/** Viewport at least as large as the canvas of the harness (ROOM_RENDER in src/config/rooms.ts). */
const VIEWPORT = { width: 2560, height: 1440 };
const PAGE_PATH = "tools/interiors/index.html";
const READY_TIMEOUT_MS = 240_000;
const POLL_MS = 250;
const HTTP_ERROR = 400;
/** Size of the pictures: must equal ROOM_RENDER.width/height in src/config/rooms.ts. */
const EXPECTED_SIZE = { width: 2400, height: 1350 };
const SIGNAL_EXIT_CODES = { SIGHUP: 129, SIGINT: 130, SIGTERM: 143, SIGBREAK: 149 };
/** Files the page may never read through the dev server (secrets, VCS data, the docs). */
const FS_DENY = [".env", ".env.*", "*.{crt,pem}", "**/.git/**", `${toPosix(ROOT)}/docs/**`];
const KB = 1024;
const DEFAULT_MAX_KB = 300;
/** Qualities tried from the best down; the first one that fits the size target wins. */
const QUALITIES = [92, 88, 84, 80, 76, 72, 68, 64, 60, 56, 52, 48];
const WEBP_EFFORT = 6;
const SOFTWARE_GL_ARGS = [
  "--use-gl=angle",
  "--use-angle=swiftshader",
  "--enable-unsafe-swiftshader",
  "--ignore-gpu-blocklist",
];
const GPU_ARGS = ["--ignore-gpu-blocklist", "--enable-gpu-rasterization"];

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const index = args.indexOf(`--${name}`);
  return index >= 0 ? (args[index + 1] ?? fallback) : fallback;
};
const only = option("room", "");
const useGpu = args.includes("--gpu");
const pngDir = option("png", "");
const maxKb = Number(option("max-kb", String(DEFAULT_MAX_KB)));
if (!Number.isFinite(maxKb) || maxKb <= 0) {
  process.stderr.write("--max-kb must be a finite number greater than 0\n");
  process.exit(1);
}
const maxBytes = maxKb * KB;

if (only && !ROOMS.includes(only)) {
  process.stderr.write(`Unknown room "${only}". Use one of: ${ROOMS.join(", ")}\n`);
  process.exit(1);
}
const rooms = only ? [only] : ROOMS;

/** Encode as WebP at the best quality that stays under `limit` bytes (the lowest if none does). */
async function encodeWebp(png, limit) {
  let last = null;
  for (const quality of QUALITIES) {
    const buffer = await sharp(png)
      .webp({ quality, effort: WEBP_EFFORT, smartSubsample: true })
      .toBuffer();
    last = { buffer, quality };
    if (buffer.length <= limit) break;
  }
  return last;
}

/** One room: open the harness, wait for the frame, screenshot the canvas. */
async function renderRoom(browser, baseUrl, id) {
  const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1 });
  try {
    // Offline render: nothing but the local server (and inline data:/blob: URLs) may load.
    const origin = new URL(baseUrl).origin;
    await context.route("**/*", (route) => {
      const url = route.request().url();
      if (url.startsWith(`${origin}/`) || url.startsWith("data:") || url.startsWith("blob:")) {
        return route.continue();
      }
      process.stderr.write(`[${id}] blocked request to ${url}\n`);
      return route.abort("blockedbyclient");
    });
    const page = await context.newPage();
    // A failed request or a script error means the frame will never come: fail at once.
    let abort = () => {};
    const aborted = new Promise((_, reject) => {
      abort = reject;
    });
    aborted.catch(() => {});
    page.on("pageerror", (error) => abort(new Error(`${id}: page error: ${error.message}`)));
    page.on("response", (response) => {
      if (response.status() >= HTTP_ERROR) {
        abort(new Error(`${id}: ${response.status()} for ${response.url()}`));
      }
    });
    page.on("console", (message) => {
      if (message.type() === "error") process.stderr.write(`[${id}] console: ${message.text()}\n`);
    });
    await page.goto(`${baseUrl}${PAGE_PATH}?room=${id}`, { waitUntil: "load" });
    await Promise.race([
      aborted,
      page.waitForFunction(() => window.__renderReady === true || window.__renderError, null, {
        timeout: READY_TIMEOUT_MS,
        polling: POLL_MS,
      }),
    ]);
    const failure = await page.evaluate(() => window.__renderError ?? "");
    if (failure) throw new Error(`${id}: ${failure}`);
    const stats = await page.evaluate(() => window.__renderStats);
    const png = await page.locator("canvas").screenshot({ type: "png" });
    const { width, height } = await sharp(png).metadata();
    if (width !== EXPECTED_SIZE.width || height !== EXPECTED_SIZE.height) {
      throw new Error(
        `${id}: screenshot is ${width}x${height}, expected ${EXPECTED_SIZE.width}x${EXPECTED_SIZE.height}`,
      );
    }
    return { png, stats };
  } finally {
    await context.close();
  }
}

const FS_ALLOW = ["src", "tools", "public", "node_modules"].map((dir) => path.join(ROOT, dir));

const server = await createServer({
  configFile: false,
  // The project root, so the page can import src/ (Vite serves nothing above its root).
  root: ROOT,
  publicDir: path.join(ROOT, "public"),
  // Keep Vite's dependency cache out of tools/ and next to the other node_modules caches.
  cacheDir: path.join(ROOT, "node_modules", ".vite-interiors"),
  logLevel: "warn",
  resolve: { tsconfigPaths: true },
  optimizeDeps: {
    include: ["three", "three/addons/utils/BufferGeometryUtils.js", "postprocessing"],
  },
  // No file watching: this server lives for a few minutes and nothing reloads.
  server: {
    host: "127.0.0.1",
    strictPort: true,
    watch: null,
    // Only what the harness reads: the page and its sources, the textures, and the dependencies.
    fs: {
      allow: FS_ALLOW,
      deny: FS_DENY,
    },
  },
});

let browser = null;
const shutdown = async () => {
  await browser?.close().catch(() => {});
  await server.close().catch(() => {});
};
let closing = false;
for (const [signal, code] of Object.entries(SIGNAL_EXIT_CODES)) {
  if (signal === "SIGBREAK" && process.platform !== "win32") continue;
  process.on(signal, () => {
    if (closing) return;
    closing = true;
    shutdown().finally(() => process.exit(code));
  });
}

const rows = [];
try {
  await server.listen();
  const baseUrl = server.resolvedUrls?.local[0];
  if (!baseUrl) throw new Error("Vite did not report a local URL");

  browser = await chromium.launch({
    headless: true,
    args: useGpu ? GPU_ARGS : SOFTWARE_GL_ARGS,
  });
  await mkdir(OUTPUT_DIR, { recursive: true });
  if (pngDir) await mkdir(pngDir, { recursive: true });

  for (const id of rooms) {
    const started = performance.now();
    const { png, stats } = await renderRoom(browser, baseUrl, id);
    const seconds = (performance.now() - started) / 1000;
    if (pngDir) await writeFile(path.join(pngDir, `${id}.png`), png);
    const { buffer, quality } = await encodeWebp(png, maxBytes);
    const file = path.join(OUTPUT_DIR, `${id}.webp`);
    await writeFile(file, buffer);
    const info = await sharp(buffer).metadata();
    rows.push({
      room: id,
      size: `${info.width}x${info.height}`,
      kb: (buffer.length / KB).toFixed(0),
      quality,
      seconds: seconds.toFixed(1),
      triangles: stats?.triangles ?? 0,
      calls: stats?.calls ?? 0,
      fits: buffer.length <= maxBytes,
    });
  }
} finally {
  await shutdown();
}

const header = ["room", "size", "KB", "webp q", "render s", "triangles", "draw calls"];
const table = [
  header,
  ...rows.map((r) => [
    r.room,
    r.size,
    `${r.kb}${r.fits ? "" : " (over target)"}`,
    String(r.quality),
    r.seconds,
    String(r.triangles),
    String(r.calls),
  ]),
];
const widths = header.map((_, i) => Math.max(...table.map((row) => row[i].length)));
for (const row of table) {
  process.stdout.write(`${row.map((cell, i) => cell.padEnd(widths[i])).join("  ")}\n`);
}
if (rows.some((r) => !r.fits)) process.exitCode = 1;
