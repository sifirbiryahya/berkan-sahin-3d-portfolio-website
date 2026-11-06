/**
 * Finds the JavaScript chunks of the production build that contain three.js, and checks that no
 * prerendered page other than "/" refers to them (docs/adr/0002, docs/PLAN.md stage 0C).
 *
 *   node scripts/find-three-chunks.mjs           report + checks (exit 1 on a violation)
 *
 * Output: .next/three-chunks.json (next to the build; Playwright empties test-results/ before a run)
 * (read by the end-to-end isolation tests). Plain Node, so it runs on Windows and macOS (CLAUDE.md
 * rule 12). Run it after `next build`.
 *
 * NOTE: the detection works on strings inside three's and postprocessing's minified code (see
 * SIGNATURES below). After a three or postprocessing version bump, check that the signatures are
 * still present in the new build (the script reports "0 chunks" or fails if they vanished).
 */
import { mkdir, readFile, readdir, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { gzipSync } from "node:zlib";

const ROOT = process.cwd();
const CHUNKS_DIR = path.join(ROOT, ".next", "static", "chunks");
const APP_DIR = path.join(ROOT, ".next", "server", "app");
const OUTPUT = path.join(ROOT, ".next", "three-chunks.json");

/**
 * Strings that only the three.js renderer code contains: its warning and error messages. One hit is
 * enough to flag a chunk. The bare class names do not work: when the bundler splits three off into
 * a shared chunk (the lazy post-processing chunk shares it), a chunk that only re-exports three's
 * names (R3F does `import * as THREE`) lists "WebGLRenderer" without containing the renderer.
 */
const SIGNATURES = ["WebGLRenderer:", "WebGLProgram:"];
/**
 * The lazily loaded post-processing code (high tier): not part of the three.js checks, only listed
 * in the report so the budget script and the quality e2e spec can tell it apart. Every effect of the
 * postprocessing library passes its own class name to its base constructor.
 */
const POSTFX_SIGNATURES = ["ToneMappingEffect"];
const KB = 1024;

/** @param {string} dir @returns {Promise<string[]>} */
async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
  const files = await Promise.all(
    entries.map((entry) =>
      entry.isDirectory() ? walk(path.join(dir, entry.name)) : [path.join(dir, entry.name)],
    ),
  );
  return files.flat();
}

const chunkFiles = (await walk(CHUNKS_DIR)).filter((file) => file.endsWith(".js"));
if (chunkFiles.length === 0) {
  console.error("No chunks found in .next/static/chunks. Run `npm run build` first.");
  process.exit(1);
}

const threeChunks = [];
const postfxChunks = [];
for (const file of chunkFiles) {
  const source = await readFile(file, "utf8");
  if (POSTFX_SIGNATURES.some((signature) => source.includes(signature))) {
    postfxChunks.push({
      file: path.basename(file),
      path: `/_next/static/chunks/${path.basename(file)}`,
      bytes: (await stat(file)).size,
      gzipBytes: gzipSync(source).length,
    });
  }
  if (!SIGNATURES.some((signature) => source.includes(signature))) continue;
  const raw = (await stat(file)).size;
  threeChunks.push({
    file: path.basename(file),
    path: `/_next/static/chunks/${path.basename(file)}`,
    bytes: raw,
    gzipBytes: gzipSync(source).length,
  });
}

const totals = {
  chunkCount: threeChunks.length,
  bytes: threeChunks.reduce((sum, chunk) => sum + chunk.bytes, 0),
  gzipBytes: threeChunks.reduce((sum, chunk) => sum + chunk.gzipBytes, 0),
};

/** Prerendered pages (index.html is "/"). */
const pages = (await walk(APP_DIR)).filter((file) => file.endsWith(".html"));
const violations = [];
const pageReport = [];
for (const page of pages) {
  const html = await readFile(page, "utf8");
  const route =
    "/" +
    path
      .relative(APP_DIR, page)
      .replace(/\\/g, "/")
      .replace(/(^|\/)index\.html$/, "")
      .replace(/\.html$/, "");
  const referenced = threeChunks
    .filter((chunk) => html.includes(chunk.file))
    .map((chunk) => chunk.file);
  pageReport.push({ route, referencesThree: referenced });
  if (referenced.length > 0) violations.push({ route, referenced });
}

await mkdir(path.dirname(OUTPUT), { recursive: true });
await writeFile(
  OUTPUT,
  JSON.stringify({ chunks: threeChunks, postfxChunks, totals, pages: pageReport }, null, 2),
);

process.stdout.write(
  `three.js chunks: ${totals.chunkCount}, ${(totals.bytes / KB).toFixed(0)} KB raw, ${(totals.gzipBytes / KB).toFixed(0)} KB gzip\n`,
);
for (const chunk of threeChunks) {
  process.stdout.write(
    `  ${chunk.file}  ${(chunk.bytes / KB).toFixed(0)} KB (${(chunk.gzipBytes / KB).toFixed(0)} KB gzip)\n`,
  );
}
for (const chunk of postfxChunks) {
  process.stdout.write(
    `post-processing chunk (lazy, high tier): ${chunk.file}  ${(chunk.bytes / KB).toFixed(0)} KB (${(chunk.gzipBytes / KB).toFixed(0)} KB gzip)\n`,
  );
}

let failed = false;
if (pages.length === 0) {
  console.error("FAIL: no prerendered pages found in .next/server/app (incomplete build?).");
  failed = true;
}
if (threeChunks.length === 0) {
  console.error("FAIL: no chunk contains three.js (is the scene bundled at all?).");
  failed = true;
}
if (threeChunks.length > 1) {
  console.error(
    "FAIL: three.js appears in more than one chunk (a second copy may have been bundled; check `npm ls three`).",
  );
  failed = true;
}
for (const violation of violations) {
  console.error(
    `FAIL: prerendered page ${violation.route} references a three.js chunk: ${violation.referenced.join(", ")}`,
  );
  failed = true;
}
if (!failed)
  process.stdout.write(
    `OK: none of the ${pages.length} prerendered pages references a three.js chunk.\n`,
  );
process.exit(failed ? 1 : 0);
