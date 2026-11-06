import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { INTERIOR_SIDEBAR_QUERY } from "@/config/ui";

const css = readFileSync(join(__dirname, "tokens.css"), "utf8");
const globals = readFileSync(join(__dirname, "globals.css"), "utf8");

function token(name: string): string | undefined {
  return new RegExp(`${name}:\\s*([^;]+);`).exec(css)?.[1]?.trim();
}

describe("layout tokens (stage 9)", () => {
  it("declares the tablet and desktop breakpoints", () => {
    expect(token("--breakpoint-md")).toBe("48rem");
    expect(token("--breakpoint-lg")).toBe("64rem");
  });

  it("keeps the sidebar query in config/ui.ts equal to the lg breakpoint", () => {
    expect(INTERIOR_SIDEBAR_QUERY).toBe(`(min-width: ${token("--breakpoint-lg")})`);
  });

  it("derives the bar offsets from the bar heights and the bottom safe area", () => {
    expect(token("--interior-bar-offset")).toBe(
      "calc(var(--interior-bar-height) + var(--safe-bottom))",
    );
    expect(token("--square-bar-offset")).toBe(
      "calc(var(--square-bar-height) + var(--safe-bottom))",
    );
    expect(token("--safe-bottom")).toBe("env(safe-area-inset-bottom, 0px)");
  });

  it("has no hard-coded 64rem media query left in globals.css (it uses the breakpoint token)", () => {
    expect(globals).not.toMatch(/min-width:\s*64rem/);
  });

  it("mirrors the prefers-reduced-motion block for data-motion=reduce", () => {
    const osBlock = /@media \(prefers-reduced-motion: reduce\) \{([\s\S]*?)\n {2}\}/.exec(globals);
    const settingBlock = /html\[data-motion="reduce"\] \*::after \{([\s\S]*?)\n {2}\}/.exec(
      globals,
    );
    const declarations = (block: string | undefined) =>
      Array.from(
        (block ?? "").matchAll(/([a-z-]+):\s*([^;{}]+);/g),
        (match) => `${match[1]}: ${match[2]}`,
      );

    expect(declarations(settingBlock?.[1]).length).toBeGreaterThan(0);
    expect(declarations(settingBlock?.[1])).toEqual(declarations(osBlock?.[1]));
  });
});
