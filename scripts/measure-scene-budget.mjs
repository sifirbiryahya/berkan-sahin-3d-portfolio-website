/**
 * Cold-load budget of the 3D square (stage 8): how many bytes the scene costs on the wire (chunk,
 * textures), how long its setup blocks the main thread (long tasks, total blocking time), how long
 * until it is ready, the renderer counters (draw calls, triangles, geometries, textures) and the
 * frame rate. Starts `next start` itself, so run it after `npm run build`. Plain Node (Windows and
 * macOS).
 *
 *   node scripts/measure-scene-budget.mjs [--label before] [--runs 3] [--write file.md]
 *
 * The frame rate is only meaningful on a real GPU: the report prints the WebGL renderer string so a
 * software renderer (SwiftShader) is visible. Pass --headed to use the machine's GPU window.
 */
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { chromium } from "@playwright/test";

const PORT = 3302;
const BASE = `http://localhost:${PORT}`;
const KB = 1024;
const MB = KB * KB;
const SCENE_TIMEOUT_MS = 120_000;
const FPS_SAMPLE_MS = 5000;
const LONG_TASK_FREE_MS = 50;
/** The budget the plan sets for the compressed initial 3D payload. */
const PAYLOAD_TARGET_BYTES = 10 * MB;

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const index = args.indexOf(`--${name}`);
  return index >= 0 ? (args[index + 1] ?? fallback) : fallback;
};
const label = option("label", "current");
const runs = Number(option("runs", "3"));
const outFile = option("write", "");
const headed = args.includes("--headed");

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

const threeReportPath = path.join(process.cwd(), ".next", "three-chunks.json");
// `next build` clears .next, so the chunk report may need to be written again.
if (!existsSync(threeReportPath)) {
  spawnSync(process.execPath, [path.join("scripts", "find-three-chunks.mjs")], { stdio: "ignore" });
}
const threeReport = JSON.parse(readFileSync(threeReportPath, "utf8"));
const threeFiles = new Set(threeReport.chunks.map((chunk) => chunk.file));

const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;
const kb = (bytes) => `${(bytes / KB).toFixed(0)} KB`;
const ms = (value) => `${Math.round(value)} ms`;
const line = (cells) => `| ${cells.join(" | ")} |`;

/** One cold load of "/" in a fresh context; resolves with everything measured. */
async function coldLoad(browser) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const session = await context.newCDPSession(page);
  await session.send("Network.enable");
  await session.send("Network.setCacheDisabled", { cacheDisabled: true });

  const requests = new Map();
  session.on("Network.requestWillBeSent", (event) => {
    requests.set(event.requestId, { url: event.request.url, bytes: 0 });
  });
  session.on("Network.loadingFinished", (event) => {
    const entry = requests.get(event.requestId);
    if (entry) entry.bytes = event.encodedDataLength;
  });

  await page.addInitScript(() => {
    window.__longTasks = [];
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        window.__longTasks.push({ start: entry.startTime, duration: entry.duration });
      }
    }).observe({ type: "longtask", buffered: true });
  });
  await page.goto(BASE, { waitUntil: "commit" });
  await page.waitForSelector('[data-scene-status="ready"]', {
    state: "attached",
    timeout: SCENE_TIMEOUT_MS,
  });
  const readyMs = await page.evaluate(() => performance.now());

  const tasks = await page.evaluate(() => window.__longTasks);
  const totalBlockingMs = tasks
    .filter((task) => task.start <= readyMs)
    .reduce((sum, task) => sum + Math.max(0, task.duration - LONG_TASK_FREE_MS), 0);
  const longestTaskMs = tasks.reduce((max, task) => Math.max(max, task.duration), 0);

  const fps = await page.evaluate(
    (sampleMs) =>
      new Promise((resolve) => {
        let frames = 0;
        const start = performance.now();
        const tick = (now) => {
          frames += 1;
          if (now - start >= sampleMs) resolve((frames * 1000) / (now - start));
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }),
    FPS_SAMPLE_MS,
  );

  const probe = await page.evaluate(() => ({
    render: window.__scene?.render,
    timing: window.__scene?.timing,
    renderer: (() => {
      const canvas = document.createElement("canvas");
      const gl = canvas.getContext("webgl2");
      const info = gl?.getExtension("WEBGL_debug_renderer_info");
      return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : "unknown";
    })(),
  }));

  let sceneChunkBytes = 0;
  let textureBytes = 0;
  let otherBytes = 0;
  for (const { url, bytes } of requests.values()) {
    const { pathname } = new URL(url);
    if (pathname.startsWith("/textures/")) textureBytes += bytes;
    else if (pathname.startsWith("/models/")) textureBytes += bytes;
    else if (threeFiles.has(pathname.split("/").pop() ?? "")) sceneChunkBytes += bytes;
    else otherBytes += bytes;
  }

  await context.close();
  return {
    readyMs,
    totalBlockingMs,
    longestTaskMs,
    fps,
    sceneChunkBytes,
    textureBytes,
    otherBytes,
    ...probe,
  };
}

await waitForServer();
const browser = await chromium.launch({
  headless: !headed,
  args: ["--ignore-gpu-blocklist", "--enable-gpu-rasterization", "--enable-unsafe-swiftshader"],
});
const results = [];
try {
  for (let run = 0; run < runs; run += 1) results.push(await coldLoad(browser));
} finally {
  await browser.close();
  stop();
}

const pick = (key) => median(results.map((result) => result[key]));
const first = results[0];
const payload = pick("sceneChunkBytes") + pick("textureBytes");
const out = [
  `## 3D budget: ${label} (median of ${runs} cold loads)`,
  "",
  `Renderer: ${first?.renderer ?? "unknown"}`,
  "",
  line(["metric", "value"]),
  line(["---", "---"]),
  line(["scene chunk (transferred)", kb(pick("sceneChunkBytes"))]),
  line(["textures (transferred)", kb(pick("textureBytes"))]),
  line([
    "initial 3D payload",
    `${kb(payload)} (target <= ${PAYLOAD_TARGET_BYTES / MB} MB: ${payload <= PAYLOAD_TARGET_BYTES ? "ok" : "OVER"})`,
  ]),
  line(["time to scene ready", ms(pick("readyMs"))]),
  line(["total blocking time until ready", ms(pick("totalBlockingMs"))]),
  line(["longest long task", ms(pick("longestTaskMs"))]),
  line(["fps (5 s, rAF)", pick("fps").toFixed(1)]),
  line(["draw calls", String(first?.render?.calls ?? 0)]),
  line(["triangles", String(first?.render?.triangles ?? 0)]),
  line([
    "geometries / textures",
    `${first?.render?.geometries ?? 0} / ${first?.render?.textures ?? 0}`,
  ]),
  line([
    "world build / shader compile",
    `${ms(first?.timing?.buildMs ?? 0)} / ${ms(first?.timing?.compileMs ?? 0)}`,
  ]),
  "",
];

process.stdout.write(`${out.join("\n")}\n`);
if (outFile) writeFileSync(outFile, `${out.join("\n")}\n`, { flag: "a" });
