/**
 * Renders baked models (and the nodes of a raw source) to PNG pictures for a look by eye
 * (docs/adr/0023): each model on a neutral grey background with a key light, in its vertex colours
 * on a standard material, from three angles (front three-quarter, side, top three-quarter), and its
 * `.low.glb` the same way when it has one. Development only: not part of the build or the tests.
 *
 *   node scripts/preview-models.mjs gym-weight-bench gym-plate-45
 *   node scripts/preview-models.mjs --pack sketchfab-gym
 *   node scripts/preview-models.mjs --source assets/models/sketchfab-gym/gym_equipment.glb --nodes
 *
 * Options: `--out <dir>` (default `.model-previews/`, git-ignored), `--size <px>` (default 512),
 * `--gpu` or `E2E_GPU=1` (draw on the machine's GPU, as the e2e config does; software GL otherwise).
 *
 * A small Node `http` server serves the repository (only GET, only files inside it) to a page that
 * imports `three` from node_modules through an import map; Playwright's Chromium (a dev dependency)
 * renders it. Plain Node, so it runs on Windows and macOS (CLAUDE.md rule 12).
 */
import { createReadStream } from "node:fs";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "@playwright/test";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MANIFEST = path.join(ROOT, "src", "config", "models.manifest.json");
const PAGE_PATH = "/__preview__.html";
const DEFAULT_SIZE = 512;
const DEFAULT_OUT = ".model-previews";
/** The three camera directions (from the model's centre), named for the file names. */
const VIEWS = [
  { name: "front", direction: [1, 0.55, 1.3] },
  { name: "side", direction: [1, 0.15, 0] },
  { name: "top", direction: [-0.7, 1.6, 0.9] },
];
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".glb": "model/gltf-binary",
  ".json": "application/json",
  ".webp": "image/webp",
};
/** The ANGLE back end that reaches the GPU on each desktop platform (as playwright.config.ts). */
const GPU_ANGLE = { win32: "d3d11", darwin: "metal" };

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const index = args.indexOf(`--${name}`);
  return index >= 0 ? (args[index + 1] ?? fallback) : fallback;
};
const valued = new Set(["out", "size", "pack", "source"]);
const positional = args.filter(
  (arg, index) => !arg.startsWith("--") && !valued.has((args[index - 1] ?? "").replace(/^--/, "")),
);
const size = Number(option("size", String(DEFAULT_SIZE)));
const outDir = path.resolve(ROOT, option("out", DEFAULT_OUT));
const useGpu = args.includes("--gpu") || process.env.E2E_GPU === "1";

/** The page: a renderer, a grey studio, and two functions the script calls. */
const PAGE = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>preview</title>
<script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script>
</head><body style="margin:0;background:#808080">
<script type="module">
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
const size = ${size};
const views = ${JSON.stringify(VIEWS)};
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(size, size);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color("#8a8a8a");
scene.add(new THREE.HemisphereLight("#ffffff", "#4a4a4a", 1.4));
const key = new THREE.DirectionalLight("#ffffff", 2.4);
scene.add(key, key.target);
const camera = new THREE.PerspectiveCamera(35, 1, 0.01, 1000);
const loader = new GLTFLoader();

function frame(object) {
  const box = new THREE.Box3().setFromObject(object);
  const centre = box.getCenter(new THREE.Vector3());
  const radius = Math.max(box.getSize(new THREE.Vector3()).length() / 2, 0.01);
  const shots = [];
  for (const view of views) {
    const direction = new THREE.Vector3(...view.direction).normalize();
    const distance = radius / Math.sin((camera.fov * Math.PI) / 360) * 1.05;
    camera.position.copy(centre).addScaledVector(direction, distance);
    camera.near = distance / 100;
    camera.far = distance * 10;
    camera.updateProjectionMatrix();
    camera.lookAt(centre);
    key.position.copy(centre).add(new THREE.Vector3(radius * 2, radius * 3, radius * 2.5));
    key.target.position.copy(centre);
    renderer.render(scene, camera);
    shots.push({ view: view.name, png: renderer.domElement.toDataURL("image/png") });
  }
  return { shots, size: box.getSize(new THREE.Vector3()).toArray() };
}

/** A baked model on one standard material: in its vertex colours, or with the picture of its atlas. */
const textures = new THREE.TextureLoader();
window.renderBaked = async (url, atlas) => {
  const gltf = await loader.loadAsync(url);
  const material = new THREE.MeshStandardMaterial({ roughness: 0.75, metalness: 0.1, side: THREE.DoubleSide });
  if (atlas) {
    material.map = await textures.loadAsync(atlas);
    material.map.flipY = false;
    material.map.colorSpace = THREE.SRGBColorSpace;
  } else {
    material.vertexColors = true;
  }
  const parts = [];
  gltf.scene.traverse((object) => {
    if (object.isMesh) {
      object.material = material;
      parts.push(object.name + ":" + (object.geometry.index ? object.geometry.index.count / 3 : 0));
    }
  });
  scene.add(gltf.scene);
  const result = frame(gltf.scene);
  scene.remove(gltf.scene);
  return { ...result, parts };
};

/** Every node of a source that holds meshes, alone, with its own materials. */
window.renderNodes = async (url) => {
  const gltf = await loader.loadAsync(url);
  gltf.scene.updateMatrixWorld(true);
  const results = [];
  const candidates = [];
  gltf.scene.traverse((object) => {
    if (object.isMesh || (object.children.length > 0 && object.children.every((child) => child.isMesh))) {
      candidates.push(object);
    }
  });
  // A mesh node is listed once: as itself unless its parent already holds only meshes.
  const listed = candidates.filter((object) => !(object.isMesh && candidates.includes(object.parent)));
  for (const object of listed) {
    const copy = object.clone(true);
    object.parent.updateWorldMatrix(true, false);
    copy.applyMatrix4(object.parent.matrixWorld);
    scene.add(copy);
    let triangles = 0;
    copy.traverse((child) => {
      if (child.isMesh) triangles += child.geometry.index ? child.geometry.index.count / 3 : child.geometry.attributes.position.count / 3;
    });
    const result = frame(copy);
    scene.remove(copy);
    results.push({ name: object.name, triangles, ...result });
  }
  return results;
};
window.ready = true;
</script></body></html>`;

/** The only folders the preview server reads from: never the root (.env, .git) or anything else. */
const SERVED = [
  "public/models",
  "assets/models",
  "node_modules/three/build",
  "node_modules/three/examples/jsm",
];

/** May this repository-relative path be served? In a served folder, with no dot-file on the way. */
function isServed(relative) {
  const segments = relative.split(path.sep);
  if (segments.some((segment) => segment.startsWith("."))) return false;
  return SERVED.some((folder) => segments.join("/").startsWith(`${folder}/`));
}

/** Serve the page, the models and three.js (GET only; `SERVED`), to this script's browser only. */
function serve() {
  const server = createServer(async (request, response) => {
    try {
      const url = new URL(request.url ?? "/", "http://localhost");
      if (request.method !== "GET") throw new Error("method");
      // Another host name that resolves here (DNS rebinding) gets nothing.
      if (request.headers.host !== `127.0.0.1:${server.address().port}`) throw new Error("host");
      if (url.pathname === PAGE_PATH) {
        response.writeHead(200, { "content-type": MIME[".html"] });
        response.end(PAGE);
        return;
      }
      const file = path.resolve(ROOT, `.${decodeURIComponent(url.pathname)}`);
      const relative = path.relative(ROOT, file);
      if (path.isAbsolute(relative) || !isServed(relative)) throw new Error("not served");
      if (!(await stat(file)).isFile()) throw new Error("not a file");
      response.writeHead(200, {
        "content-type": MIME[path.extname(file)] ?? "application/octet-stream",
      });
      createReadStream(file).pipe(response);
    } catch {
      response.writeHead(404);
      response.end();
    }
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve(server));
  });
}

/** Write a data-URL PNG. */
async function savePng(name, dataUrl) {
  const file = path.join(outDir, `${name}.png`);
  await writeFile(file, Buffer.from(dataUrl.replace(/^data:image\/png;base64,/, ""), "base64"));
  return path.relative(ROOT, file);
}

const manifest = JSON.parse(await readFile(MANIFEST, "utf8"));
const pack = option("pack", null);
const ids = [
  ...positional,
  ...(pack ? manifest.models.filter((row) => row.pack === pack).map((row) => row.id) : []),
];
const source = option("source", null);
if (ids.length === 0 && !source) {
  process.stderr.write(
    "usage: node scripts/preview-models.mjs <id>... | --pack <pack> | --source <file> --nodes\n",
  );
  process.exit(1);
}

await mkdir(outDir, { recursive: true });
const server = await serve();
const address = server.address();
const port = typeof address === "object" && address ? address.port : 0;
const angle = GPU_ANGLE[process.platform];
const browser = await chromium.launch({
  args: useGpu
    ? [...(angle ? [`--use-angle=${angle}`] : []), "--enable-gpu", "--ignore-gpu-blocklist"]
    : [],
});
try {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  page.on("pageerror", (error) => process.stderr.write(`page error: ${error.message}\n`));
  // A downloaded GLB may name outside files: the page only ever talks to this server.
  const origin = `http://127.0.0.1:${port}`;
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    const local = url.origin === origin || url.protocol === "blob:" || url.protocol === "data:";
    return local ? route.continue() : route.abort();
  });
  await page.goto(`${origin}${PAGE_PATH}`);
  await page.waitForFunction(() => window.ready === true);

  for (const id of ids) {
    const row = manifest.models.find((entry) => entry.id === id);
    if (!row) {
      process.stderr.write(`${id}: not in the manifest\n`);
      continue;
    }
    const variants = [{ suffix: "", file: `/public/models/${row.pack}/${id}.glb` }];
    if (row.lowTriangles !== undefined) {
      variants.push({ suffix: ".low", file: `/public/models/${row.pack}/${id}.low.glb` });
    }
    for (const variant of variants) {
      const result = await page.evaluate(({ file, atlas }) => window.renderBaked(file, atlas), {
        file: variant.file,
        atlas: row.atlas
          ? `/public/models/atlas/${row.atlas.group}-color${variant.suffix}.webp`
          : null,
      });
      const files = [];
      for (const shot of result.shots) {
        files.push(await savePng(`${id}${variant.suffix}-${shot.view}`, shot.png));
      }
      const dims = result.size.map((value) => value.toFixed(2)).join(" x ");
      process.stdout.write(
        `${id}${variant.suffix}: ${dims} m, parts ${result.parts.join(" ")}\n  ${files.join("\n  ")}\n`,
      );
    }
  }

  if (source) {
    const url = `/${path.relative(ROOT, path.resolve(ROOT, source)).split(path.sep).join("/")}`;
    const base = path.basename(source, path.extname(source));
    const results = await page.evaluate((file) => window.renderNodes(file), url);
    for (const result of results) {
      const safe = result.name.replace(/[^A-Za-z0-9_.-]/g, "_");
      const files = [];
      for (const shot of result.shots) {
        files.push(await savePng(`${base}--${safe}-${shot.view}`, shot.png));
      }
      const dims = result.size.map((value) => value.toFixed(2)).join(" x ");
      process.stdout.write(
        `${result.name}: ${result.triangles} triangles, ${dims} (source units)\n  ${files[0]}\n`,
      );
    }
  }
} finally {
  await browser.close();
  server.close();
}
