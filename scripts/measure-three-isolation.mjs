/**
 * Measurements for docs/spikes/0001-r3f-next.md: how much JavaScript each page downloads, whether
 * any interior page (or its link prefetching) ever fetches the 3D scene, and what the scene costs
 * on "/". Starts `next start` itself, so run it after `npm run build`. Plain Node (Windows/macOS).
 *
 *   node scripts/measure-three-isolation.mjs
 */
import { spawn } from "node:child_process";
import path from "node:path";

import { chromium } from "@playwright/test";

const PORT = 3300;
const BASE = `http://localhost:${PORT}`;
const KB = 1024;
const SETTLE_MS = 5000;
const SCENE_TIMEOUT_MS = 60_000;
const ROUND_TRIPS = 8;
const INTERIOR = [
  "/cv",
  "/hakkimda",
  "/paylasimlar",
  "/paylasimlar/sitemiz-yayinda",
  "/iletisim",
  "/gizlilik",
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

/** @param {import("@playwright/test").Page} page */
function track(page) {
  const scripts = new Map();
  const routerRequests = [];
  page.on("requestfinished", async (request) => {
    const url = new URL(request.url());
    if (url.searchParams.has("_rsc")) routerRequests.push(url.pathname);
    if (!url.pathname.startsWith("/_next/static/") || !url.pathname.endsWith(".js")) return;
    const sizes = await request.sizes().catch(() => null);
    scripts.set(path.posix.basename(url.pathname), sizes ? sizes.responseBodySize : 0);
  });
  return { scripts, routerRequests };
}

const total = (scripts, names = [...scripts.keys()]) =>
  names.reduce((sum, name) => sum + (scripts.get(name) ?? 0), 0);
const kb = (bytes) => `${(bytes / KB).toFixed(1)} KB`;
const line = (cells) => `| ${cells.join(" | ")} |`;

await waitForServer();
const browser = await chromium.launch({ args: ["--enable-precise-memory-info"] });
const out = [];

try {
  // Scene closure = scripts of "/" with WebGL minus scripts of "/" without WebGL.
  const noGl = await browser.newContext();
  const noGlPage = await noGl.newPage();
  await noGlPage.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind, ...args) {
      return kind === "webgl2" || kind === "webgl" ? null : original.apply(this, [kind, ...args]);
    };
  });
  const noGlSeen = track(noGlPage);
  await noGlPage.goto(BASE);
  await noGlPage.waitForLoadState("networkidle");
  await noGl.close();

  const glContext = await browser.newContext();
  const glPage = await glContext.newPage();
  const glSeen = track(glPage);
  const started = Date.now();
  await glPage.goto(BASE);
  await glPage.waitForSelector('[data-scene-status="ready"]', {
    state: "attached",
    timeout: SCENE_TIMEOUT_MS,
  });
  const readyMs = Date.now() - started;
  await glPage.waitForLoadState("networkidle");
  const closure = [...glSeen.scripts.keys()].filter((name) => !noGlSeen.scripts.has(name));
  await glContext.close();

  out.push("## JavaScript downloaded per page (transfer size, production build, cold cache)", "");
  out.push(
    line(["Page", "Scripts", "JS transferred", "Scene chunks requested"]),
    line(["---", "---", "---", "---"]),
  );
  out.push(
    line([
      "/ (WebGL missing: scene never loads)",
      noGlSeen.scripts.size,
      kb(total(noGlSeen.scripts)),
      0,
    ]),
    line(["/ (with scene)", glSeen.scripts.size, kb(total(glSeen.scripts)), closure.length]),
  );

  // The page's own JavaScript: router prefetch requests are blocked, so nothing else is fetched.
  const baseRows = [];
  for (const route of INTERIOR) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await context.route(
      (url) => url.searchParams.has("_rsc"),
      (handler) => handler.abort(),
    );
    const page = await context.newPage();
    const seen = track(page);
    await page.goto(BASE + route);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(SETTLE_MS / 5);
    baseRows.push(line([route, seen.scripts.size, kb(total(seen.scripts))]));
    await context.close();
  }

  const interiorRows = [];
  for (const route of INTERIOR) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const seen = track(page);
    await page.goto(BASE + route);
    await page.waitForLoadState("networkidle");
    for (const link of await page
      .getByRole("navigation", { name: "Sayfalar" })
      .getByRole("link")
      .all()) {
      await link.hover();
    }
    await page.mouse.wheel(0, 2000);
    await page.waitForTimeout(SETTLE_MS);
    const sceneHits = [...seen.scripts.keys()].filter((name) => closure.includes(name));
    interiorRows.push(
      line([
        route,
        seen.scripts.size,
        kb(total(seen.scripts)),
        sceneHits.length,
        seen.routerRequests.length,
      ]),
    );
    await context.close();
  }
  out.push("", "## Interior pages: their own JavaScript (router prefetch blocked = page base)", "");
  out.push(line(["Page", "Scripts", "JS transferred"]), line(["---", "---", "---"]), ...baseRows);
  out.push("", "## Interior pages after 5 s with hovering every menu link and scrolling", "");
  out.push(
    line(["Page", "Scripts", "JS transferred", "Scene chunks requested", "Router (RSC) requests"]),
    line(["---", "---", "---", "---", "---"]),
    ...interiorRows,
  );

  out.push("", "## The scene closure (requested only on '/' when WebGL exists)", "");
  out.push(line(["Chunk", "Transfer size"]), line(["---", "---"]));
  for (const name of closure) out.push(line([name, kb(glSeen.scripts.get(name) ?? 0)]));
  out.push(line(["**Total**", `**${kb(total(glSeen.scripts, closure))}**`]));
  out.push(
    "",
    `Time from navigation start to "ready" on "/" (software GL, this machine): ${readyMs} ms`,
  );

  // Memory over repeated "/" <-> interior round trips (same canvas, frameloop never when away).
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(BASE + "/cv");
  await page.getByRole("link", { name: "Meydana Dön" }).click();
  await page.waitForSelector('[data-scene-status="ready"]', {
    state: "attached",
    timeout: SCENE_TIMEOUT_MS,
  });
  const cdp = await context.newCDPSession(page);
  await cdp.send("Performance.enable");
  const heap = async () => {
    const { metrics } = await cdp.send("Performance.getMetrics");
    return metrics.find((metric) => metric.name === "JSHeapUsedSize")?.value ?? 0;
  };
  await cdp.send("HeapProfiler.collectGarbage").catch(() => undefined);
  const before = await heap();
  const canvasesBefore = await page.locator("canvas").count();
  for (let trip = 0; trip < ROUND_TRIPS; trip += 1) {
    await page.goBack();
    await page.waitForURL(/\/cv$/);
    await page.goForward();
    await page.waitForURL(/\/$/);
    await page.waitForTimeout(300);
  }
  await cdp.send("HeapProfiler.collectGarbage").catch(() => undefined);
  const after = await heap();
  const stats = await page.evaluate(() => window.__scene);
  out.push(
    "",
    "## Repeated square <-> interior round trips",
    "",
    `${ROUND_TRIPS} round trips: canvases ${canvasesBefore} -> ${await page.locator("canvas").count()}, JS heap ${kb(before)} -> ${kb(after)}, context losses ${stats?.contextLosses}.`,
  );
  await context.close();
} finally {
  await browser.close();
  stop();
}

process.stdout.write(out.join("\n") + "\n");
