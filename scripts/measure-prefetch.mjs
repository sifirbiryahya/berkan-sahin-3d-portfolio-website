/**
 * Measurements for docs/adr/0010-door-transitions.md: what an interior page costs on its first
 * load (and that it contains no 3D), and how long "Meydana Dön" takes to reach a rendering square
 * from a page that was opened directly, with and without fetching the 3D scene early. Starts
 * `next start` itself, so run it after `npm run build` and on a quiet machine. Plain Node
 * (Windows/macOS).
 *
 *   node scripts/measure-prefetch.mjs
 *
 * Variants (both start on /hakkimda opened directly, then click "Meydana Dön"):
 *   click : the product as built: the scene is requested at the click.
 *   idle  : an idle prefetch is simulated by injecting <link rel="prefetch"> for the scene chunk a
 *           few seconds after the page loaded (what a requestIdleCallback prefetch would do), so
 *           the chunk is already in the cache when the visitor clicks.
 * Network: unthrottled, and "Fast 4G" / "Slow 4G" through the DevTools protocol.
 */
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";

import { chromium } from "@playwright/test";

const PORT = 3301;
const BASE = `http://localhost:${PORT}`;
const KB = 1024;
const MB = KB * KB;
const BITS_PER_BYTE = 8;
const IDLE_PREFETCH_AFTER_MS = 3000;
const SCENE_TIMEOUT_MS = 120_000;
const RUNS = 2;

/** Chrome DevTools "Fast 4G" and "Slow 4G" presets (bytes per second, milliseconds). */
const NETWORKS = [
  { name: "unthrottled", conditions: null },
  {
    name: "fast 4G",
    conditions: {
      offline: false,
      latency: 40,
      downloadThroughput: (9 * MB) / BITS_PER_BYTE,
      uploadThroughput: (1.5 * MB) / BITS_PER_BYTE,
    },
  },
  {
    name: "slow 4G",
    conditions: {
      offline: false,
      latency: 150,
      downloadThroughput: (1.6 * MB) / BITS_PER_BYTE,
      uploadThroughput: (0.75 * MB) / BITS_PER_BYTE,
    },
  },
];

const nextBin = path.join(process.cwd(), "node_modules", "next", "dist", "bin", "next");
const server = spawn(process.execPath, [nextBin, "start", "-p", String(PORT)], {
  stdio: "ignore",
  env: { ...process.env, CONTACT_DELIVERY_MODE: "console" },
});
const stop = () => server.kill();
process.on("exit", stop);

async function waitForServer() {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      if ((await fetch(BASE)).ok) return;
    } catch {
      // not up yet
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error("next start did not come up");
}

const threeReport = JSON.parse(
  readFileSync(path.join(process.cwd(), ".next", "three-chunks.json"), "utf8"),
);
const threeFiles = threeReport.chunks.map((chunk) => chunk.file);

const kb = (bytes) => `${(bytes / KB).toFixed(1)} KB`;
const seconds = (ms) => `${(ms / 1000).toFixed(2)} s`;
const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;
const line = (cells) => `| ${cells.join(" | ")} |`;

/** @param {import("@playwright/test").Browser} browser */
async function newPage(browser, network) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  if (network.conditions) {
    const session = await context.newCDPSession(page);
    await session.send("Network.enable");
    await session.send("Network.emulateNetworkConditions", network.conditions);
  }
  return { context, page };
}

/** First load of an interior page: scripts downloaded, and whether any is the scene. */
async function interiorFirstLoad(browser, network, route) {
  const { context, page } = await newPage(browser, network);
  const scripts = new Map();
  page.on("requestfinished", async (request) => {
    const url = new URL(request.url());
    if (!url.pathname.startsWith("/_next/static/") || !url.pathname.endsWith(".js")) return;
    const sizes = await request.sizes().catch(() => null);
    scripts.set(path.posix.basename(url.pathname), sizes ? sizes.responseBodySize : 0);
  });
  const started = Date.now();
  await page.goto(`${BASE}${route}`, { waitUntil: "load" });
  const loadMs = Date.now() - started;
  await page.waitForLoadState("networkidle");
  const bytes = [...scripts.values()].reduce((sum, size) => sum + size, 0);
  const hasThree = threeFiles.some((file) => scripts.has(file));
  await context.close();
  return { loadMs, bytes, count: scripts.size, hasThree };
}

/** From the click on "Meydana Dön" to the scene rendering, and to the end of the exit. */
async function backToSquare(browser, network, variant) {
  const { context, page } = await newPage(browser, network);
  // Was the scene chunk answered from a cache (the prefetch) when the page asked for it?
  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.enable");
  let chunkFromCache = false;
  let chunkFetched = false;
  cdp.on("Network.responseReceived", (event) => {
    const file = new URL(event.response.url).pathname.split("/").pop() ?? "";
    if (!threeFiles.includes(file) || !armed) return;
    chunkFetched = true;
    if (event.response.fromPrefetchCache || event.response.fromDiskCache) chunkFromCache = true;
  });
  let armed = false;
  await page.goto(`${BASE}/hakkimda`, { waitUntil: "load" });
  await page.waitForLoadState("networkidle");

  if (variant === "idle") {
    await page.evaluate(
      ({ files, delay }) =>
        new Promise((resolve) => {
          setTimeout(() => {
            for (const file of files) {
              const link = document.createElement("link");
              link.rel = "prefetch";
              link.as = "script";
              link.href = `/_next/static/chunks/${file}`;
              document.head.append(link);
            }
            resolve(undefined);
          }, delay);
        }),
      { files: threeFiles, delay: IDLE_PREFETCH_AFTER_MS },
    );
    // Let the prefetch finish (it is the whole point of the variant).
    await page.waitForLoadState("networkidle");
  }

  armed = true;
  const clickedAt = Date.now();
  await page.getByRole("link", { name: "Meydana Dön" }).click();
  await page.waitForSelector('[data-scene-status="ready"]', {
    state: "attached",
    timeout: SCENE_TIMEOUT_MS,
  });
  const readyMs = Date.now() - clickedAt;
  await page.waitForFunction(
    () => window.__scene?.sequence === null && window.__scene?.phase === "idle",
    null,
    { timeout: SCENE_TIMEOUT_MS },
  );
  const doneMs = Date.now() - clickedAt;
  await context.close();
  return { readyMs, doneMs, chunkFromCache, chunkFetched };
}

await waitForServer();
const browser = await chromium.launch();
const out = [];

try {
  out.push("## Interior pages: first load (no 3D)", "");
  out.push(line(["network", "page", "load", "scripts", "JS bytes", "three?"]));
  out.push(line(["---", "---", "---", "---", "---", "---"]));
  for (const network of NETWORKS) {
    for (const route of ["/cv", "/hakkimda"]) {
      const result = await interiorFirstLoad(browser, network, route);
      out.push(
        line([
          network.name,
          route,
          seconds(result.loadMs),
          String(result.count),
          kb(result.bytes),
          result.hasThree ? "YES" : "no",
        ]),
      );
    }
  }

  out.push("", '## /hakkimda opened directly, then "Meydana Dön"', "");
  out.push(
    line([
      "network",
      "variant",
      "click to scene ready",
      "click to exit finished",
      "chunk from cache",
    ]),
  );
  out.push(line(["---", "---", "---", "---", "---"]));
  for (const network of NETWORKS) {
    for (const variant of ["click", "idle"]) {
      const ready = [];
      const done = [];
      let cached = 0;
      for (let run = 0; run < RUNS; run += 1) {
        const result = await backToSquare(browser, network, variant);
        ready.push(result.readyMs);
        done.push(result.doneMs);
        if (result.chunkFromCache) cached += 1;
      }
      out.push(
        line([
          network.name,
          variant,
          seconds(median(ready)),
          seconds(median(done)),
          `${cached}/${RUNS}`,
        ]),
      );
    }
  }
} finally {
  await browser.close();
  stop();
}

process.stdout.write(`${out.join("\n")}\n`);
