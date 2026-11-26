/**
 * Downloads CC0 models from Poly Haven (https://polyhaven.com) for the atlas bake path
 * (docs/adr/0022): the 1k glTF, its .bin and the jpg textures it names (Diffuse, nor_gl, arm).
 *
 *   node scripts/fetch-polyhaven.mjs --out <empty dir> <asset id> [<asset id> ...]
 *   node scripts/fetch-polyhaven.mjs --out <empty dir> --manifest
 *   node scripts/fetch-polyhaven.mjs --out <empty dir> --force <asset id>
 *
 * An asset whose folder assets/models/polyhaven/<id>/ already exists is refused unless `--force`
 * is given (the source files of a baked model are not overwritten by accident).
 *
 * `--manifest` reads every entry of src/config/models.manifest.json whose pack is "polyhaven" (the
 * asset id is the first folder of its `source`).
 *
 * The downloads are untrusted data. They land in a NEW, empty directory given by `--out` (this
 * script stays outside it), the md5 of every file is checked against the official API
 * (https://api.polyhaven.com/files/<id>), every path of the API is checked to stay inside the asset
 * folder, and only the files the glTF refers to are copied to assets/models/polyhaven/<id>/ with a
 * License.txt. Plain Node 24 `fetch`, no dependency beyond the project's `zod`.
 */
import { createHash } from "node:crypto";
import { access, copyFile, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import { z } from "zod";

const ROOT = process.cwd();
const MANIFEST = path.join(ROOT, "src", "config", "models.manifest.json");
const SOURCE_DIR = path.join(ROOT, "assets", "models", "polyhaven");
const PACK = "polyhaven";
const API_FILES = "https://api.polyhaven.com/files/";
const ASSET_PAGE = "https://polyhaven.com/a/";
const DOWNLOAD_HOST = "dl.polyhaven.org";
const RESOLUTION = "1k";
const USER_AGENT = "portfolio-asset-fetch";
const REQUEST_TIMEOUT_MS = 60_000;
const MAX_FILE_BYTES = 25 * 1024 * 1024;
const ASSET_ID = /^[a-z0-9_]+$/i;
const SAFE_PATH = /^[A-Za-z0-9_-][A-Za-z0-9_.-]*(\/[A-Za-z0-9_-][A-Za-z0-9_.-]*)*$/;
const ISO_DATE_LENGTH = 10;
/** A glTF with 1k textures lists a handful of files; a long list is not a model of ours. */
const MAX_INCLUDE_FILES = 16;
/** Names Windows reserves (with or without an extension): a file called like this cannot be made there. */
const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

const fileSchema = z.object({
  url: z.string().url(),
  md5: z.string().regex(/^[0-9a-f]{32}$/),
  size: z.number().int().nonnegative(),
});
const gltfSchema = fileSchema.extend({ include: z.record(z.string(), fileSchema) });
const apiSchema = z.object({ gltf: z.record(z.string(), z.object({ gltf: gltfSchema })) });
const gltfJsonSchema = z.object({
  buffers: z.array(z.object({ uri: z.string().optional() })).default([]),
  images: z.array(z.object({ uri: z.string().optional() })).default([]),
});

/** @param {string[]} argv */
function parseArguments(argv) {
  let out;
  let fromManifest = false;
  let force = false;
  const ids = [];
  for (let i = 0; i < argv.length; i += 1) {
    const argument = argv[i] ?? "";
    if (argument === "--out") {
      out = argv[(i += 1)];
    } else if (argument === "--manifest") {
      fromManifest = true;
    } else if (argument === "--force") {
      force = true;
    } else if (argument.startsWith("--")) {
      throw new Error(`Unknown option ${argument}`);
    } else {
      ids.push(argument);
    }
  }
  if (!out) throw new Error("Give an empty download directory: --out <dir>");
  return { out: path.resolve(out), fromManifest, force, ids };
}

/** The Poly Haven asset ids of the manifest rows with pack "polyhaven". */
async function manifestIds() {
  const manifest = JSON.parse(await readFile(MANIFEST, "utf8"));
  const found = new Set();
  for (const model of manifest.models ?? []) {
    if (model.pack !== PACK) continue;
    const [folder] = String(model.source ?? "").split("/");
    if (folder) found.add(folder);
  }
  return [...found];
}

/** A relative path from the API that stays inside the asset folder, or an error. */
function safeRelative(relative) {
  const segments = relative.split("/");
  if (!SAFE_PATH.test(relative) || segments.includes("..")) {
    throw new Error(`Unsafe path in the API answer: "${relative}"`);
  }
  // "con.txt" is as reserved as "con" on Windows.
  for (const segment of segments) {
    const stem = segment.split(".")[0] ?? "";
    if (WINDOWS_RESERVED.test(stem)) {
      throw new Error(`Reserved file name in the API answer: "${relative}"`);
    }
  }
  return relative;
}

async function download(url, expectedMd5, expectedSize) {
  const parsed = new URL(url);
  if (parsed.protocol !== "https:" || parsed.hostname !== DOWNLOAD_HOST) {
    throw new Error(`Refusing to download from ${parsed.origin}`);
  }
  if (expectedSize > MAX_FILE_BYTES) throw new Error(`${url} is larger than the size cap`);
  // No redirects: the host check above must hold for the bytes we actually read.
  const response = await fetch(url, {
    headers: { "User-Agent": USER_AGENT },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    redirect: "error",
  });
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  const declared = Number(response.headers.get("content-length") ?? 0);
  if (declared > MAX_FILE_BYTES) throw new Error(`${url} is larger than the size cap`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length > MAX_FILE_BYTES) throw new Error(`${url} is larger than the size cap`);
  const md5 = createHash("md5").update(bytes).digest("hex");
  if (md5 !== expectedMd5) throw new Error(`${url}: md5 ${md5} does not match the API's`);
  return bytes;
}

async function exists(target) {
  try {
    await access(target);
    return true;
  } catch {
    return false;
  }
}

async function fetchAsset(id, outRoot, force) {
  if (!ASSET_ID.test(id)) throw new Error(`"${id}" is not a Poly Haven asset id`);
  if (!force && (await exists(path.join(SOURCE_DIR, id)))) {
    throw new Error(
      `assets/models/${PACK}/${id}/ already exists: pass --force to download it again`,
    );
  }
  const response = await fetch(`${API_FILES}${id}`, {
    headers: { "User-Agent": USER_AGENT },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    redirect: "error",
  });
  if (!response.ok) throw new Error(`${id}: the API answered HTTP ${response.status}`);
  const files = apiSchema.parse(await response.json());
  const gltf = files.gltf[RESOLUTION]?.gltf;
  if (!gltf) throw new Error(`${id}: no ${RESOLUTION} glTF`);

  const folder = path.join(outRoot, id);
  const gltfName = safeRelative(path.posix.basename(new URL(gltf.url).pathname));
  const includes = Object.entries(gltf.include);
  if (includes.length > MAX_INCLUDE_FILES) {
    throw new Error(
      `${id}: ${includes.length} files in the glTF's list (at most ${MAX_INCLUDE_FILES})`,
    );
  }
  // Two names that differ only in case are one file on Windows and macOS.
  const lowered = new Set([gltfName.toLowerCase()]);
  for (const [relative] of includes) {
    const key = safeRelative(relative).toLowerCase();
    if (lowered.has(key))
      throw new Error(`${id}: "${relative}" collides with another name in the list`);
    lowered.add(key);
  }
  const downloaded = new Map();
  downloaded.set(gltfName, await download(gltf.url, gltf.md5, gltf.size));
  for (const [relative, file] of includes) {
    downloaded.set(safeRelative(relative), await download(file.url, file.md5, file.size));
  }
  for (const [relative, bytes] of downloaded) {
    const target = path.join(folder, ...relative.split("/"));
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, bytes);
  }

  // Only what the glTF refers to is kept.
  const json = gltfJsonSchema.parse(JSON.parse(downloaded.get(gltfName).toString("utf8")));
  const needed = [gltfName];
  for (const item of [...json.buffers, ...json.images]) {
    if (item.uri === undefined || item.uri.startsWith("data:")) {
      throw new Error(`${id}: only external files are supported`);
    }
    const relative = safeRelative(decodeURIComponent(item.uri));
    if (!downloaded.has(relative))
      throw new Error(`${id}: "${relative}" was not in the API's list`);
    needed.push(relative);
  }

  const destination = path.join(SOURCE_DIR, id);
  for (const relative of needed) {
    const target = path.join(destination, ...relative.split("/"));
    await mkdir(path.dirname(target), { recursive: true });
    await copyFile(path.join(folder, ...relative.split("/")), target);
  }
  const date = new Date().toISOString().slice(0, ISO_DATE_LENGTH);
  await writeFile(
    path.join(destination, "License.txt"),
    `CC0 1.0, Poly Haven, ${ASSET_PAGE}${id}, downloaded ${date}\n`,
  );
  return { id, files: needed.length, gltfName };
}

try {
  const { out, fromManifest, force, ids } = parseArguments(process.argv.slice(2));
  const wanted = [...new Set([...ids, ...(fromManifest ? await manifestIds() : [])])];
  if (wanted.length === 0) throw new Error("No asset ids: pass ids or --manifest");

  await mkdir(out, { recursive: true });
  if ((await readdir(out)).length > 0) {
    throw new Error(`${out} is not empty: download into a new, empty directory`);
  }
  for (const id of wanted) {
    const result = await fetchAsset(id, out, force);
    process.stdout.write(
      `${result.id}: ${result.files} files -> assets/models/${PACK}/${result.id}/ (${result.gltfName})\n`,
    );
  }
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
}
