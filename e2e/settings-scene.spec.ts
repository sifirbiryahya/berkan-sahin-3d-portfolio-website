import { expect, test, type CDPSession, type Locator, type Page } from "@playwright/test";

import { SCENE_TIMEOUT_MS, openSquare, scene } from "./helpers";
import { gearButton, openSettings, settingsDialog } from "./settingsHelpers";

/**
 * The settings dialog and the running 3D scene (docs/adr/0012): the dialog rests the frame loop
 * and puts the scene out of reach, and "Basit mod" switched on over a running scene keeps the same
 * canvas (paused, hidden) instead of unmounting it, because a disposed renderer leaks a WebGL
 * context (three keeps it alive through a shared texture).
 */

const SCENE = "[data-scene-status]";
const TOGGLE_ROUNDS = 4;
/** Animation frames to let go by before a "nothing moved" check. */
const IDLE_FRAMES = 12;

const labelOf = (dialog: Locator, text: string) =>
  dialog.locator("label").filter({ hasText: text });

/** Lets some browser frames go by (the page's own, whatever the scene does). */
async function idleFrames(page: Page, count = IDLE_FRAMES): Promise<void> {
  await page.evaluate(
    (frames) =>
      new Promise<void>((resolve) => {
        let left = frames;
        const tick = () => {
          left -= 1;
          if (left <= 0) resolve();
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }),
    count,
  );
}

/** Counts every WebGL context a canvas hands out, from the first script on. */
async function countContexts(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const counter = window as unknown as { __contexts: number };
    counter.__contexts = 0;
    const seen = new WeakSet<HTMLCanvasElement>();
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function patched(
      this: HTMLCanvasElement,
      ...args: Parameters<typeof original>
    ) {
      const context = original.apply(this, args) as unknown;
      if (context && String(args[0]).startsWith("webgl") && !seen.has(this)) {
        seen.add(this);
        counter.__contexts += 1;
      }
      return context as ReturnType<typeof original>;
    } as typeof original;
  });
}

const contexts = (page: Page) =>
  page.evaluate(() => (window as unknown as { __contexts: number }).__contexts);
const canvases = (page: Page) => page.evaluate(() => document.querySelectorAll("canvas").length);

/** WebGL2 contexts still alive in the page's heap (the leak, as the audit measured it). */
async function liveWebgl2Contexts(cdp: CDPSession): Promise<number> {
  await cdp.send("HeapProfiler.collectGarbage");
  const proto = await cdp.send("Runtime.evaluate", {
    expression: "WebGL2RenderingContext.prototype",
  });
  const objects = await cdp.send("Runtime.queryObjects", {
    prototypeObjectId: proto.result.objectId ?? "",
  });
  const length = await cdp.send("Runtime.callFunctionOn", {
    objectId: objects.objects.objectId ?? "",
    functionDeclaration: "function () { return this.length; }",
    returnByValue: true,
  });
  return Number(length.result.value);
}

test.describe("with the scene running", () => {
  test.setTimeout(SCENE_TIMEOUT_MS * 2);
  test.skip(({ isMobile }) => isMobile, "desktop pointer");

  test("the open dialog rests the frame loop and the scene, and closing wakes them", async ({
    page,
  }) => {
    await openSquare(page);
    const frames = () => scene(page, (probe) => probe.frames);
    expect(await scene(page, (probe) => probe.frameloop)).toBe("always");

    const dialog = await openSettings(page);
    await expect.poll(() => scene(page, (probe) => probe.frameloop)).toBe("never");
    await expect(page.locator(SCENE)).toHaveJSProperty("inert", true);
    const resting = await frames();
    await idleFrames(page);
    expect(await frames()).toBe(resting);

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect.poll(() => scene(page, (probe) => probe.frameloop)).toBe("always");
    await expect(page.locator(SCENE)).toHaveJSProperty("inert", false);
    await expect.poll(frames).toBeGreaterThan(resting);
  });

  test("'Basit mod' on and off again keeps one canvas and one WebGL context", async ({ page }) => {
    await countContexts(page);
    await openSquare(page);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("HeapProfiler.enable");
    const baseline = {
      created: await contexts(page),
      canvases: await canvases(page),
      alive: await liveWebgl2Contexts(cdp),
    };
    expect(baseline.canvases).toBe(1);
    expect(baseline.created).toBeGreaterThanOrEqual(1);

    for (let round = 0; round < TOGGLE_ROUNDS; round += 1) {
      const dialog = await openSettings(page);
      await labelOf(dialog, "Basit mod").click();
      // The cards take over; the canvas stays, paused, hidden and out of reach.
      await expect(
        page.getByRole("navigation", { name: "Sayfalar" }).getByRole("link"),
      ).toHaveCount(5);
      await expect(page.locator(SCENE)).toHaveAttribute("data-scene-status", "unsupported");
      await expect(page.locator(SCENE)).toHaveAttribute("data-scene-active", "false");
      await expect(page.locator(SCENE)).toHaveJSProperty("inert", true);
      await expect(page.locator(SCENE)).toHaveAttribute("aria-hidden", "true");
      await expect(page.locator(SCENE)).toBeHidden();
      await expect.poll(() => scene(page, (probe) => probe.frameloop)).toBe("never");

      await labelOf(dialog, "Basit mod").click();
      // The same canvas comes back: no loading screen, no new context.
      await expect(page.locator(SCENE)).toHaveAttribute("data-scene-status", "ready");
      await expect(page.getByRole("button", { name: "3D'yi aç" })).toHaveCount(0);
      await page.keyboard.press("Escape");
      await expect(settingsDialog(page)).toBeHidden();
      await expect.poll(() => scene(page, (probe) => probe.frameloop)).toBe("always");
      await expect(page.locator(SCENE)).toBeVisible();

      expect(await contexts(page), `contexts created after round ${round + 1}`).toBe(
        baseline.created,
      );
      expect(await canvases(page)).toBe(baseline.canvases);
    }
    expect(await liveWebgl2Contexts(cdp)).toBe(baseline.alive);
    // Still a working scene: it keeps drawing.
    const frames = await scene(page, (probe) => probe.frames);
    await expect.poll(() => scene(page, (probe) => probe.frames)).toBeGreaterThan(frames);
  });

  test("turning 'Basit mod' on during a walk stops the walk", async ({ page }) => {
    await openSquare(page);
    await page.locator('nav[aria-label="Sayfalar"] a[data-target="cv"]').click();
    await expect.poll(() => scene(page, (probe) => probe.phase)).toBe("moving");

    const dialog = await openSettings(page);
    await labelOf(dialog, "Basit mod").click();

    await expect.poll(() => scene(page, (probe) => probe.phase)).toBe("idle");
    await expect(page.getByRole("button", { name: /Vazgeç/ })).toHaveCount(0);
    await expect(gearButton(page)).toBeVisible();
  });
});
