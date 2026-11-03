// PostToolUse hook: format the edited file with the project's Prettier.
// Cross-platform (Windows/macOS/Linux): Node built-ins only, no shell, no jq.
// Exit codes: 0 = done or skipped, 2 = Prettier failed (stderr is shown to Claude).
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

const SKIPPED_SEGMENTS = new Set(["node_modules", ".next", ".claude"]);
const SKIPPED_PREFIXES = [["docs", "design"]];
const PRETTIER_TIMEOUT_MS = 20_000;

function readStdin() {
  return new Promise((resolve) => {
    let data = "";
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (chunk) => (data += chunk));
    process.stdin.on("end", () => resolve(data));
    process.stdin.on("error", () => resolve(data));
  });
}

function shouldSkip(relativePath) {
  if (relativePath.startsWith("..") || path.isAbsolute(relativePath)) return true;
  const segments = relativePath.split(path.sep);
  if (segments.some((segment) => SKIPPED_SEGMENTS.has(segment))) return true;
  return SKIPPED_PREFIXES.some((prefix) => prefix.every((part, index) => segments[index] === part));
}

async function main() {
  let filePath;
  try {
    const input = JSON.parse(await readStdin());
    filePath = input?.tool_input?.file_path;
  } catch {
    return 0;
  }
  if (typeof filePath !== "string" || filePath.length === 0) return 0;

  const projectDir = path.resolve(process.env.CLAUDE_PROJECT_DIR ?? process.cwd());
  const absolutePath = path.resolve(projectDir, filePath);
  if (!existsSync(absolutePath)) return 0;
  if (shouldSkip(path.relative(projectDir, absolutePath))) return 0;

  const prettierBin = path.join(projectDir, "node_modules", "prettier", "bin", "prettier.cjs");
  if (!existsSync(prettierBin)) return 0;

  const result = spawnSync(
    process.execPath,
    [prettierBin, "--write", "--ignore-unknown", "--log-level", "warn", "--no-color", absolutePath],
    { cwd: projectDir, encoding: "utf8", timeout: PRETTIER_TIMEOUT_MS },
  );

  if (result.error || result.status !== 0) {
    const detail = result.error?.message ?? result.stderr?.trim() ?? "unknown error";
    process.stderr.write(
      `Prettier failed for ${path.relative(projectDir, absolutePath)}:\n${detail}\n`,
    );
    return 2;
  }
  return 0;
}

process.exitCode = await main();
