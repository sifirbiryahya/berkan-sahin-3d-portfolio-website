/**
 * Cold-load budget of the 3D square (stage 8): how many bytes the scene costs on the wire (chunk,
 * textures; split at "ready", because the districts' models follow the square), how long its setup blocks the main thread (long tasks, total blocking time), how long
 * until it is ready, the renderer counters (draw calls, triangles, geometries, textures) and the
 * frame rate. Starts `next start` itself, so run it after `npm run build`. Plain Node (Windows and
 * macOS).
 *
 *   node scripts/measure-scene-budget.mjs [--label before] [--runs 3] [--write file.md]
 *       [--query "quality=high"] [--time day|evening|night] [--uncapped] [--viewpoints] [--phone]
 *
 * --phone measures in a phone viewport (390x844 CSS px, device pixel ratio 3, touch) instead of the
 * 1440x900 desktop window: pair it with --query "quality=low", the tier phones get.
 *
 * --viewpoints also measures the draw calls and triangles where the visitor can stand (docs/adr/0019:
 * the budget holds for the scene seen from any point): the spawn point and every open district,
 * reached through the bar's "Bölgeler" list under reduced motion (placed, not walked).
 *
 * --query appends a query string to the measured URL (for example the `?quality=high` override of
 * docs/adr/0011, so the high tier can be measured deterministically). With --viewpoints and no
 * --query the tier is fixed to `quality=medium` (and the script says so): left to "auto" the tier
 * drops by itself while the camera moves between viewpoints, which measures a different scene.
 *
 * --time sets the look of the square the way the settings panel does (auto, morning, day, evening
 * or night; default: the visitor's setting, "auto" = the local clock), by saving it into
 * localStorage before the page runs. The worst cases are the evening and the night (lantern pools,
 * fireflies, lit windows), so measure those too. --uncapped (with --headed)
 * lifts the 60/144 Hz frame limiter so the fps shows how much GPU headroom is left instead of the
 * display's refresh rate.
 *
 * The frame rate is only meaningful on a real GPU: the report prints the WebGL renderer string so a
 * software renderer (SwiftShader) is visible. Pass --headed to use the machine's GPU window, or
 * --gpu to draw headless on the GPU through ANGLE (the same flags as `E2E_GPU=1` in
 * playwright.config.ts). Without either, headless Chromium falls back to software GL, slow enough
 * that the quality monitor drops the tier.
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
const viewpoints = args.includes("--viewpoints");
/** The tier a viewpoint run measures when no --query fixes one (it must not drop by itself). */
const VIEWPOINT_DEFAULT_QUERY = "quality=medium";
const explicitQuery = option("query", "");
const query = explicitQuery || (viewpoints ? VIEWPOINT_DEFAULT_QUERY : "");
if (viewpoints && !explicitQuery) {
  console.error(`--viewpoints without --query: measuring with ?${VIEWPOINT_DEFAULT_QUERY}`);
}
/**
 * The time of day written into the settings (docs/adr/0019 and e2e/settingsHelpers.ts
 * `seedSettings`). Keep in step with TIME_OF_DAY_SETTING_VALUES (src/config/timeOfDay.ts) and
 * SETTINGS_STORAGE (src/config/settings.ts): a plain script cannot import the TypeScript config.
 */
const TIME_VALUES = ["auto", "morning", "day", "evening", "night"];
const SETTINGS_KEY = "berkan-portfolio:settings";
const SETTINGS_VERSION = 1;
const timeOfDay = option("time", "");
if (timeOfDay && !TIME_VALUES.includes(timeOfDay)) {
  console.error(`--time must be one of: ${TIME_VALUES.join(", ")} (got "${timeOfDay}")`);
  process.exit(1);
}
const uncapped = args.includes("--uncapped");
/**
 * The budget of the scene seen from any point: keep in step with BUDGET in src/config/budget.ts
 * (a unit test, tests/scripts/measureBudget.test.ts, compares them). The draw call limit depends on
 * the quality tier that was measured.
 */
const BUDGET_CALLS = { low: 120, medium: 200, high: 200 };
const BUDGET_TRIANGLES = { low: 160_000, medium: 400_000, high: 400_000 };
/** Time to wait between checks at a viewpoint. */
const SETTLE_MS = 1500;
/**
 * The probe samples the renderer's counters every PROBE_RENDER_EVERY_FRAMES (src/config/scene.ts,
 * 30) frames: a viewpoint is read once two samples have been taken there (slow on software GL).
 */
const SAMPLE_FRAMES = 2 * 30;
const SCENE_URL = query ? `${BASE}/?${query}` : BASE;
const UNCAPPED_ARGS = ["--disable-frame-rate-limit", "--disable-gpu-vsync"];
const gpu = args.includes("--gpu");
const phone = args.includes("--phone");
/** The browser window measured: a desktop window, or a phone (--phone) like the e2e mobile checks. */
const VIEWPORT = phone
  ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }
  : { viewport: { width: 1440, height: 900 } };
/** The ANGLE back end that reaches the GPU on each desktop platform (as in playwright.config.ts). */
const GPU_ANGLE = { win32: "d3d11", darwin: "metal" };
const angle = GPU_ANGLE[process.platform];
const GPU_ARGS = [...(angle === undefined ? [] : [`--use-angle=${angle}`]), "--enable-gpu"];

/**
 * Saves the --time choice as the visitor's setting before any page script runs (a payload with only
 * the changed field is valid: the others take their defaults, src/lib/settingsStorage.ts).
 */
async function seedTimeOfDay(context) {
  if (!timeOfDay) return;
  await context.addInitScript(
    ([key, value]) => {
      try {
        window.localStorage.setItem(key, value);
      } catch {
        // Storage can be blocked: the page then runs on the local clock.
      }
    },
    [SETTINGS_KEY, JSON.stringify({ version: SETTINGS_VERSION, settings: { timeOfDay } })],
  );
}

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
const postfxFiles = new Set((threeReport.postfxChunks ?? []).map((chunk) => chunk.file));

/** Where the background music lives (`MUSIC.src`, src/config/audio.ts). */
const MUSIC_PATH = "/audio/";

const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;
const kb = (bytes) => `${(bytes / KB).toFixed(0)} KB`;
const ms = (value) => `${Math.round(value)} ms`;
const line = (cells) => `| ${cells.join(" | ")} |`;

/**
 * The JavaScript every page ships (no scene): what an interior page requests. The scene's own
 * chunks are everything else a cold load of "/" fetches, however the bundler happens to split them.
 */
async function sharedScripts(browser) {
  const context = await browser.newContext();
  const page = await context.newPage();
  const scripts = new Set();
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.endsWith(".js")) scripts.add(pathname.split("/").pop() ?? "");
  });
  await page.goto(`${BASE}/cv`, { waitUntil: "networkidle" });
  await context.close();
  return scripts;
}

/** A texture or a baked model (not the page's code). */
function isAsset(url) {
  const { pathname } = new URL(url);
  return pathname.startsWith("/textures/") || pathname.startsWith("/models/");
}

/** One cold load of "/" in a fresh context; resolves with everything measured. */
async function coldLoad(browser, shared) {
  const context = await browser.newContext({ ...VIEWPORT });
  await seedTimeOfDay(context);
  const page = await context.newPage();
  const session = await context.newCDPSession(page);
  await session.send("Network.enable");
  await session.send("Network.setCacheDisabled", { cacheDisabled: true });

  const requests = new Map();
  session.on("Network.requestWillBeSent", (event) => {
    requests.set(event.requestId, { url: event.request.url, bytes: 0, received: 0 });
  });
  session.on("Network.dataReceived", (event) => {
    const entry = requests.get(event.requestId);
    if (entry) entry.received += event.encodedDataLength;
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
  await page.goto(SCENE_URL, { waitUntil: "commit" });
  await page.waitForSelector('[data-scene-status="ready"]', {
    state: "attached",
    timeout: SCENE_TIMEOUT_MS,
  });
  const readyMs = await page.evaluate(() => performance.now());
  // What has arrived by now is what the visitor waited for; the districts' models follow (stage 17A).
  const filesAtReady = [...requests.values()].filter(({ url, bytes }) => bytes > 0 && isAsset(url));
  const assetBytesAtReady = filesAtReady.reduce((sum, { bytes }) => sum + bytes, 0);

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

  // Everything after "ready" too: the districts, the environment and the composer come in then.
  const allTasks = await page.evaluate(() => window.__longTasks);
  const totalBlockingWholeMs = allTasks.reduce(
    (sum, task) => sum + Math.max(0, task.duration - LONG_TASK_FREE_MS),
    0,
  );

  const probe = await page.evaluate(() => ({
    render: window.__scene?.render,
    quality: window.__scene?.quality,
    postfx: window.__scene?.postfx,
    timing: window.__scene?.timing,
    renderer: (() => {
      const canvas = document.createElement("canvas");
      const gl = canvas.getContext("webgl2");
      const info = gl?.getExtension("WEBGL_debug_renderer_info");
      return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : "unknown";
    })(),
  }));

  let sceneChunkBytes = 0;
  let postfxBytes = 0;
  let textureBytes = 0;
  let otherBytes = 0;
  // The background music (docs/adr/0018): the script's own reads of the page count as a visitor's
  // gesture, so it is asked for during a run. It is not part of what the page needs to load.
  let musicBytes = 0;
  for (const [, { url, bytes, received }] of requests) {
    if (new URL(url).pathname.startsWith(MUSIC_PATH)) {
      // A media request is often still open: what has arrived so far counts.
      musicBytes += Math.max(bytes, received);
      continue;
    }
    const { pathname } = new URL(url);
    if (isAsset(url)) textureBytes += bytes;
    else if (!pathname.endsWith(".js") || shared.has(pathname.split("/").pop() ?? ""))
      otherBytes += bytes;
    else if (postfxFiles.has(pathname.split("/").pop() ?? "")) postfxBytes += bytes;
    else sceneChunkBytes += bytes;
  }

  await context.close();
  return {
    readyMs,
    totalBlockingMs,
    totalBlockingWholeMs,
    longestTaskMs,
    fps,
    sceneChunkBytes,
    postfxBytes,
    textureBytes,
    assetBytesAtReady,
    otherBytes,
    musicBytes,
    ...probe,
  };
}

/** Draw calls and triangles at the spawn point and in every open district (docs/adr/0019). */
async function measureViewpoints(browser) {
  const context = await browser.newContext({
    ...VIEWPORT,
    reducedMotion: "reduce",
  });
  await seedTimeOfDay(context);
  const page = await context.newPage();
  await page.goto(SCENE_URL);
  await page.waitForSelector('[data-scene-status="ready"]', {
    state: "attached",
    timeout: SCENE_TIMEOUT_MS,
  });
  const read = () =>
    page.evaluate(() => ({
      calls: window.__scene?.render?.calls ?? 0,
      triangles: window.__scene?.render?.triangles ?? 0,
      district: window.__scene?.player?.district ?? null,
      built: window.__scene?.districtsBuilt ?? 0,
      frames: window.__scene?.frames ?? 0,
    }));
  /** Waits until enough frames have been drawn here for fresh counters, then reads them. */
  const settled = async () => {
    const from = (await read()).frames;
    const deadline = Date.now() + SCENE_TIMEOUT_MS;
    while ((await read()).frames < from + SAMPLE_FRAMES && Date.now() < deadline) {
      await page.waitForTimeout(SETTLE_MS);
    }
    const { calls, triangles } = await read();
    return { calls, triangles };
  };
  // The districts are built after the square is ready.
  const until = Date.now() + SCENE_TIMEOUT_MS;
  const districts = await page
    .locator("[data-district]")
    .evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-district")));
  while ((await read()).built < districts.length && Date.now() < until) {
    await page.waitForTimeout(SETTLE_MS);
  }
  const rows = [{ name: "spawn", ...(await settled()) }];
  for (const id of districts) {
    await page.locator("[data-district-menu]").click();
    await page.locator(`[data-district="${id}"]`).click();
    const arrival = Date.now() + SCENE_TIMEOUT_MS;
    while ((await read()).district !== id && Date.now() < arrival) await page.waitForTimeout(250);
    rows.push({ name: id, ...(await settled()) });
  }
  await context.close();
  return rows;
}

await waitForServer();
const browser = await chromium.launch({
  headless: !headed,
  args: [
    "--ignore-gpu-blocklist",
    "--enable-gpu-rasterization",
    "--enable-unsafe-swiftshader",
    ...(gpu ? GPU_ARGS : []),
    ...(uncapped ? UNCAPPED_ARGS : []),
  ],
});
const results = [];
let viewpointRows = null;
try {
  const shared = await sharedScripts(browser);
  for (let run = 0; run < runs; run += 1) results.push(await coldLoad(browser, shared));
  if (viewpoints) viewpointRows = await measureViewpoints(browser);
} finally {
  await browser.close();
  stop();
}

const pick = (key) => median(results.map((result) => result[key]));
const first = results[0];
/** Llvmpipe / SwiftShader run the shaders on the CPU: timings and frame rates mean little there. */
const SOFTWARE_RENDERER = /swiftshader|llvmpipe|software/i;
const softwareRenderer = SOFTWARE_RENDERER.test(String(first?.renderer ?? ""));
const payload = pick("sceneChunkBytes") + pick("postfxBytes") + pick("textureBytes");
const measuredTier = first?.quality ?? "medium";
// A tier the script does not know is held to the strictest budget (low), never a looser one.
const callBudget = BUDGET_CALLS[measuredTier] ?? BUDGET_CALLS.low;
const triangleBudget = BUDGET_TRIANGLES[measuredTier] ?? BUDGET_TRIANGLES.low;
const out = [
  `## 3D budget: ${label} (median of ${runs} cold loads${query ? `, ?${query}` : ""}${timeOfDay ? `, time: ${timeOfDay}` : ""}${uncapped ? ", frame limiter off" : ""}${phone ? ", phone 390x844 DPR 3" : ""})`,
  "",
  `Renderer: ${first?.renderer ?? "unknown"}`,
  ...(softwareRenderer
    ? ["", "software renderer: TBT/fps not comparable (the GPU work runs on the CPU)"]
    : []),
  "",
  line(["metric", "value"]),
  line(["---", "---"]),
  line(["scene chunks (transferred)", kb(pick("sceneChunkBytes"))]),
  line(["post-processing chunk (transferred)", kb(pick("postfxBytes"))]),
  line(["textures and models before ready (transferred)", kb(pick("assetBytesAtReady"))]),
  line(["textures and models, ready + 5 s (transferred)", kb(pick("textureBytes"))]),
  line(["page shell: HTML, CSS, shared JS (transferred)", kb(pick("otherBytes"))]),
  line(["background music (on the first gesture, transferred)", kb(pick("musicBytes"))]),
  line(["tier / post-processing at the end", `${first?.quality ?? "?"} / ${first?.postfx ?? "?"}`]),
  line([
    "3D payload, ready + 5 s",
    `${kb(payload)} (target <= ${PAYLOAD_TARGET_BYTES / MB} MB: ${payload <= PAYLOAD_TARGET_BYTES ? "ok" : "OVER"})`,
  ]),
  line(["time to scene ready", ms(pick("readyMs"))]),
  line(["total blocking time until ready", ms(pick("totalBlockingMs"))]),
  line(["total blocking time, whole load (ready + 5 s)", ms(pick("totalBlockingWholeMs"))]),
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
  ...(viewpointRows
    ? [
        `### Seen from where the visitor can stand (${measuredTier} tier: budget ${callBudget} calls, ${triangleBudget} triangles)`,
        "",
        line(["viewpoint", "draw calls", "triangles", "within budget"]),
        line(["---", "---", "---", "---"]),
        ...viewpointRows.map((row) =>
          line([
            row.name,
            String(row.calls),
            String(row.triangles),
            row.calls <= callBudget && row.triangles <= triangleBudget ? "ok" : "OVER",
          ]),
        ),
        "",
      ]
    : []),
];

process.stdout.write(`${out.join("\n")}\n`);
if (outFile) writeFileSync(outFile, `${out.join("\n")}\n`, { flag: "a" });
