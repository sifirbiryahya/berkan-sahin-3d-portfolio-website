import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;
const BASE_URL = `http://localhost:${PORT}`;
const isCI = Boolean(process.env.CI);

/**
 * Opt-in (`E2E_GPU=1`, never on CI): headless Chromium draws WebGL on the machine's GPU instead of
 * its software renderer (SwiftShader). Several times faster and far lighter on the CPU locally. Off
 * by default: the suite's timeouts and the quality tier it meets were measured on software GL.
 * A few walk-timing tests on the square (Escape stopping a walk, a focused bar entry) can fail on
 * a fast GPU; software GL is the reference, so re-run failures without the flag
 * (`npx playwright test --last-failed`).
 */
const useGpu = process.env.E2E_GPU === "1" && !isCI;
/** The ANGLE back end that reaches the GPU on each desktop platform. */
const GPU_ANGLE: Partial<Record<NodeJS.Platform, string>> = { win32: "d3d11", darwin: "metal" };
const angle = GPU_ANGLE[process.platform];
const gpuArgs = [
  ...(angle === undefined ? [] : [`--use-angle=${angle}`]),
  "--enable-gpu",
  "--ignore-gpu-blocklist",
];

/**
 * End-to-end tests run against the production build (`next start`), because that is what ships.
 * `npm run test:e2e` builds first.
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  // The 3D scene renders continuously (software GL on CI and many laptops): more workers starve each other.
  workers: 2,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  reporter: isCI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: BASE_URL,
    trace: "on-first-retry",
    // The background music (docs/adr/0018) may play during a run: the browser's output is muted.
    launchOptions: { args: ["--mute-audio", ...(useGpu ? gpuArgs : [])] },
  },
  projects: [
    { name: "desktop-chrome", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile-chrome", use: { ...devices["Pixel 5"] } },
  ],
  webServer: {
    command: `npm run start -- --port ${PORT}`,
    url: BASE_URL,
    reuseExistingServer: !isCI,
    timeout: 120_000,
    // The contact API logs messages instead of e-mailing them: no key is needed (or wanted) here.
    env: { CONTACT_DELIVERY_MODE: "console" },
  },
});
