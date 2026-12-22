import path from "node:path";

import { ESLint } from "eslint";
import { beforeAll, describe, expect, it } from "vitest";

/**
 * Verifies the module boundary rules from eslint/boundaries.mjs against the real project config.
 * Code is linted as text under a virtual file path, so no fixture files are needed.
 */

const ROOT = process.cwd();
/**
 * The first lint loads the whole project config (the Next.js and TypeScript presets: thousands of
 * small files). On a cold disk with the full suite beside it that took more than 90 s, so it happens
 * once in the setup with a wide limit of its own; the cases after it take milliseconds.
 */
const SETUP_TIMEOUT_MS = 300_000;

let eslint: ESLint;

beforeAll(async () => {
  eslint = new ESLint({ cwd: ROOT });
  await eslint.lintText("export {};\n", { filePath: path.join(ROOT, "src/lib/example.ts") });
}, SETUP_TIMEOUT_MS);

async function errorRulesFor(filePath: string, code: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath: path.join(ROOT, filePath) });
  if (!result) {
    throw new Error(`ESLint returned no result for ${filePath}`);
  }
  return result.messages
    .filter((message) => message.severity === 2)
    .map((message) => message.ruleId ?? `parse-error: ${message.message}`);
}

const IMPORT_RULE = "no-restricted-imports";
const SYNTAX_RULE = "no-restricted-syntax";

describe("src/components", () => {
  const file = "src/components/ui/Example.tsx";

  it("may not import src/three through the alias", async () => {
    expect(
      await errorRulesFor(file, `import { Scene } from "@/three/Scene";\nexport { Scene };\n`),
    ).toEqual([IMPORT_RULE]);
  });

  it("may not import src/three through a relative path", async () => {
    expect(
      await errorRulesFor(file, `import { Scene } from "../../three/Scene";\nexport { Scene };\n`),
    ).toEqual([IMPORT_RULE]);
  });

  it("may not import three or react-three packages", async () => {
    expect(
      await errorRulesFor(file, `import * as THREE from "three";\nexport { THREE };\n`),
    ).toEqual([IMPORT_RULE]);
    expect(
      await errorRulesFor(
        file,
        `import { Canvas } from "@react-three/fiber";\nexport { Canvas };\n`,
      ),
    ).toEqual([IMPORT_RULE]);
    expect(
      await errorRulesFor(
        file,
        `import { BloomEffect } from "postprocessing";\nexport { BloomEffect };\n`,
      ),
    ).toEqual([IMPORT_RULE]);
  });

  it("may not dynamically import src/three", async () => {
    expect(
      await errorRulesFor(file, `export const load = () => import("@/three/Scene");\n`),
    ).toEqual([SYNTAX_RULE]);
  });

  it("may import shared layers", async () => {
    expect(
      await errorRulesFor(file, `import { SITE } from "@/config/site";\nexport { SITE };\n`),
    ).toEqual([]);
  });
});

describe("components/scene/SceneHost.tsx and the other scene components", () => {
  it.each([
    "src/components/scene/SceneHost.tsx",
    "src/components/scene/LoadingOverlay.tsx",
    "src/components/scene/SceneFallback.tsx",
  ])("%s may not import src/three (only SceneLoader.tsx may)", async (file) => {
    expect(
      await errorRulesFor(
        file,
        `import { SceneRoot } from "@/three/SceneRoot";\nexport { SceneRoot };\n`,
      ),
    ).toEqual([IMPORT_RULE]);
    expect(
      await errorRulesFor(file, `export const load = () => import("@/three/SceneRoot");\n`),
    ).toEqual([SYNTAX_RULE]);
  });
});

describe("components/scene/SceneLoader.tsx (the only bridge)", () => {
  const file = "src/components/scene/SceneLoader.tsx";

  it("may dynamically import src/three", async () => {
    expect(
      await errorRulesFor(file, `export const load = () => import("@/three/SceneEntry");\n`),
    ).toEqual([]);
  });

  it("still may not import three packages", async () => {
    expect(
      await errorRulesFor(file, `import * as THREE from "three";\nexport { THREE };\n`),
    ).toEqual([IMPORT_RULE]);
    expect(await errorRulesFor(file, `export const load = () => import("three");\n`)).toEqual([
      SYNTAX_RULE,
    ]);
  });
});

describe("src/three", () => {
  const file = "src/three/world/Example.tsx";

  it("may not import src/components", async () => {
    expect(
      await errorRulesFor(
        file,
        `import { SkipLink } from "@/components/a11y/SkipLink";\nexport { SkipLink };\n`,
      ),
    ).toEqual([IMPORT_RULE]);
    expect(
      await errorRulesFor(
        file,
        `import { SkipLink } from "../../components/a11y/SkipLink";\nexport { SkipLink };\n`,
      ),
    ).toEqual([IMPORT_RULE]);
  });

  it("may not import src/app", async () => {
    expect(await errorRulesFor(file, `import page from "@/app/page";\nexport { page };\n`)).toEqual(
      [IMPORT_RULE],
    );
  });

  it("may not dynamically import src/components", async () => {
    expect(
      await errorRulesFor(
        file,
        `export const load = () => import("@/components/a11y/SkipLink");\n`,
      ),
    ).toEqual([SYNTAX_RULE]);
  });

  it("may import three, react-three packages and shared layers", async () => {
    const code = [
      `import * as THREE from "three";`,
      `import { Canvas } from "@react-three/fiber";`,
      `import { BloomEffect } from "postprocessing";`,
      `import { SITE } from "@/config/site";`,
      `export { THREE, Canvas, BloomEffect, SITE };`,
      ``,
    ].join("\n");
    expect(await errorRulesFor(file, code)).toEqual([]);
  });
});

describe("shared layers (config, store, content, lib)", () => {
  it.each([
    "src/config/example.ts",
    "src/store/example.ts",
    "src/content/example.ts",
    "src/lib/example.ts",
  ])("%s may not import components, three, app or three packages", async (file) => {
    expect(
      await errorRulesFor(
        file,
        `import { SkipLink } from "@/components/a11y/SkipLink";\nexport { SkipLink };\n`,
      ),
    ).toEqual([IMPORT_RULE]);
    expect(
      await errorRulesFor(file, `import { Scene } from "@/three/Scene";\nexport { Scene };\n`),
    ).toEqual([IMPORT_RULE]);
    expect(await errorRulesFor(file, `import page from "@/app/page";\nexport { page };\n`)).toEqual(
      [IMPORT_RULE],
    );
    expect(
      await errorRulesFor(file, `import * as THREE from "three";\nexport { THREE };\n`),
    ).toEqual([IMPORT_RULE]);
  });
});

describe("src/app", () => {
  const file = "src/app/example/page.tsx";

  it("may not import three packages directly", async () => {
    expect(
      await errorRulesFor(file, `import * as THREE from "three";\nexport { THREE };\n`),
    ).toEqual([IMPORT_RULE]);
  });

  it("may compose components and src/three", async () => {
    const code = [
      `import { SkipLink } from "@/components/a11y/SkipLink";`,
      `import { Scene } from "@/three/Scene";`,
      `export { SkipLink, Scene };`,
      ``,
    ].join("\n");
    expect(await errorRulesFor(file, code)).toEqual([]);
  });
});

describe("the bare zod package", () => {
  const code = `import { z } from "zod";
export const schema = z.string();
`;

  it.each([
    "src/components/ui/Example.tsx",
    "src/three/world/Example.tsx",
    "src/config/example.ts",
    "src/content/example.ts",
    "src/lib/example.ts",
    "src/app/example/page.tsx",
  ])(
    "%s must import z from @/lib/zod (it turns off Zod's code generation, ADR-0005)",
    async (file) => {
      expect(await errorRulesFor(file, code)).toEqual([IMPORT_RULE]);
      expect(
        await errorRulesFor(
          file,
          `import { z } from "@/lib/zod";
export const schema = z.string();
`,
        ),
      ).toEqual([]);
    },
  );

  it("is allowed in src/lib/zod.ts, the wrapper itself", async () => {
    expect(await errorRulesFor("src/lib/zod.ts", code)).toEqual([]);
  });
});
