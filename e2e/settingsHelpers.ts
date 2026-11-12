import { readFileSync } from "node:fs";
import path from "node:path";

import { expect, type Locator, type Page } from "@playwright/test";

import { SETTINGS_STORAGE, type SettingsValues } from "@/config/settings";

/** Helpers of the stage 9 specs (settings, simple mode, responsive, keyboard, axe). */

/** The axe rule sets every scan uses: WCAG 2.0, 2.1 and 2.2, levels A and AA. */
export const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"] as const;

export const PHONE = { width: 360, height: 800 } as const;
export const TABLET = { width: 768, height: 1024 } as const;
export const DESKTOP = { width: 1440, height: 900 } as const;

/** `lg`: from this width the interior menu is a sidebar (config/ui.ts INTERIOR_SIDEBAR_QUERY). */
export const SIDEBAR_MIN_WIDTH_PX = 1024;

/** The interior pages (the post page is one more of them). */
export const INTERIOR_PATHS = [
  "/hakkimda",
  "/cv",
  "/paylasimlar",
  "/paylasimlar/yeni-bir-baslangic",
  "/iletisim",
] as const;

/**
 * Saves settings into localStorage before any page script runs, once: a reload keeps what the page
 * changed afterwards (the seed is written only when nothing is saved yet).
 */
export async function seedSettings(page: Page, patch: Partial<SettingsValues>): Promise<void> {
  const settings: SettingsValues = {
    quality: "auto",
    motion: "system",
    mode: "auto",
    hints: true,
    timeOfDay: "auto",
    ...patch,
  };
  await page.addInitScript(
    ([key, value]) => {
      try {
        if (window.localStorage.getItem(key) === null) window.localStorage.setItem(key, value);
      } catch {
        // Storage can be blocked: the test then runs on the defaults.
      }
    },
    [
      SETTINGS_STORAGE.key,
      JSON.stringify({ version: SETTINGS_STORAGE.version, settings }),
    ] as const,
  );
}

export async function storedSettings(page: Page): Promise<unknown> {
  return page.evaluate((key) => {
    const raw = window.localStorage.getItem(key);
    return raw === null ? null : (JSON.parse(raw) as unknown);
  }, SETTINGS_STORAGE.key);
}

export function gearButton(page: Page): Locator {
  return page.getByRole("button", { name: "Ayarlar" });
}

export function settingsDialog(page: Page): Locator {
  return page.getByRole("dialog", { name: "Ayarlar" });
}

/** Opens the settings dialog with a click and waits for it. */
export async function openSettings(page: Page): Promise<Locator> {
  await gearButton(page).click();
  const dialog = settingsDialog(page);
  await expect(dialog).toBeVisible();
  return dialog;
}

/** Names of the JavaScript chunks that make up the 3D scene (written by `npm run check:three-chunks`). */
export function threeChunkFiles(): string[] {
  const report = JSON.parse(
    readFileSync(path.join(process.cwd(), ".next", "three-chunks.json"), "utf8"),
  ) as { chunks: { file: string }[] };
  return report.chunks.map((chunk) => chunk.file);
}

/** Records the file names of every JavaScript chunk the page requests. */
export function recordScripts(page: Page): Set<string> {
  const scripts = new Set<string>();
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname.startsWith("/_next/static/") && url.pathname.endsWith(".js")) {
      scripts.add(path.posix.basename(url.pathname));
    }
  });
  return scripts;
}

/** The page scrolls sideways (something is wider than the viewport). */
export async function hasHorizontalScroll(page: Page): Promise<boolean> {
  return page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
}
