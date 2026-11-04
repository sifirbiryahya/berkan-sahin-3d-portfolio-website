import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;
const BASE_URL = `http://localhost:${PORT}`;
const isCI = Boolean(process.env.CI);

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
