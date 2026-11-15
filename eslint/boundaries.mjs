/**
 * Module boundary rules (ADR-0004).
 *
 *   src/three      3D code (three, R3F, drei). May not import src/components or src/app.
 *   src/components UI code. May not import src/three (single exception: SceneLoader.tsx).
 *   config|store|content|lib   shared layers. May not import components, three or app.
 *
 * `three`, `three/*`, `postprocessing` and `@react-three/*` may only be imported inside src/three.
 *
 * The rules are specifier-based (regular expressions on the import string), not
 * resolution-based, so they work for the "@/" alias and for relative paths alike and need no
 * resolver. Each regex is written so that one specifier matches at most one pattern per block
 * (one error, one accurate message). Lint is the first line of defence; the real guarantee that
 * interior pages never ship three is the build-output test (stage 0C).
 */

/** `three`, `three/...`, `postprocessing`, `@react-three/...` (bare packages). */
const THREE_PACKAGE = String.raw`^(three(/|$)|postprocessing(/|$)|@react-three/)`;
/** A path into the src/three layer: `@/three/x`, `../../three/x` (but not the bare package). */
const THREE_LAYER = String.raw`^(?!three(/|$))(.*/)?three(/|$)`;
const COMPONENTS_LAYER = String.raw`(^|/)components(/|$)`;
const APP_LAYER = String.raw`(^|/)app(/|$)`;
/** components, three or app layer paths (bare `three` excluded: it is a package). */
const UPPER_OR_THREE_LAYER = String.raw`^(?!three(/|$))(.*/)?(components|three|app)(/|$)`;
const COMPONENTS_OR_APP_LAYER = String.raw`(^|/)(components|app)(/|$)`;

/** The bare `zod` package (and its subpaths): the app imports `z` from `@/lib/zod` (docs/adr/0005). */
const ZOD_PACKAGE = String.raw`^zod(/|$)`;
const MSG_ZOD_PACKAGE =
  'Import Zod from "@/lib/zod": it turns off the code generation that an enforced CSP would report (docs/adr/0005).';

const MSG_THREE_PACKAGE =
  "three, three/*, postprocessing and @react-three/* may only be imported inside src/three (ADR-0004).";
const MSG_THREE_LAYER =
  "src/components must not import src/three. The only bridge is components/scene/SceneLoader.tsx (ADR-0004).";
const MSG_UPPER_LAYER = "src/three must not import src/components or src/app (ADR-0004).";
const MSG_SHARED_LAYER =
  "config, store, content and lib are shared layers; they must not import components, three or app (ADR-0004).";

/**
 * esquery regex literals cannot contain "/", so slashes are written as \x2f.
 * @param {string} regex plain regex source, "/" allowed
 */
const toEsqueryRegex = (regex) => `/${regex.replaceAll("/", String.raw`\x2f`)}/`;

/** @param {string} regex @param {string} message */
const importBan = (regex, message) => ({ regex, message });

/** @param {string} regex @param {string} message */
const dynamicImportBan = (regex, message) => ({
  selector: `ImportExpression[source.value=${toEsqueryRegex(regex)}]`,
  message,
});

const SCENE_LOADER = "src/components/scene/SceneLoader.tsx";

export const boundaryConfigs = [
  {
    name: "boundaries/components",
    files: ["src/components/**/*.{ts,tsx}"],
    ignores: [SCENE_LOADER],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            importBan(THREE_PACKAGE, MSG_THREE_PACKAGE),
            importBan(THREE_LAYER, MSG_THREE_LAYER),
            importBan(ZOD_PACKAGE, MSG_ZOD_PACKAGE),
          ],
        },
      ],
      "no-restricted-syntax": [
        "error",
        dynamicImportBan(THREE_PACKAGE, MSG_THREE_PACKAGE),
        dynamicImportBan(THREE_LAYER, MSG_THREE_LAYER),
      ],
    },
  },
  {
    name: "boundaries/scene-loader",
    files: [SCENE_LOADER],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: [importBan(THREE_PACKAGE, MSG_THREE_PACKAGE)] },
      ],
      "no-restricted-syntax": ["error", dynamicImportBan(THREE_PACKAGE, MSG_THREE_PACKAGE)],
    },
  },
  {
    name: "boundaries/three",
    files: ["src/three/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            importBan(COMPONENTS_LAYER, MSG_UPPER_LAYER),
            importBan(APP_LAYER, MSG_UPPER_LAYER),
            importBan(ZOD_PACKAGE, MSG_ZOD_PACKAGE),
          ],
        },
      ],
      "no-restricted-syntax": ["error", dynamicImportBan(COMPONENTS_OR_APP_LAYER, MSG_UPPER_LAYER)],
    },
  },
  {
    name: "boundaries/shared-layers",
    files: ["src/{config,store,content,lib}/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            importBan(THREE_PACKAGE, MSG_THREE_PACKAGE),
            importBan(UPPER_OR_THREE_LAYER, MSG_SHARED_LAYER),
            importBan(ZOD_PACKAGE, MSG_ZOD_PACKAGE),
          ],
        },
      ],
      "no-restricted-syntax": [
        "error",
        dynamicImportBan(THREE_PACKAGE, MSG_THREE_PACKAGE),
        dynamicImportBan(UPPER_OR_THREE_LAYER, MSG_SHARED_LAYER),
      ],
    },
  },
  {
    name: "boundaries/app",
    files: ["src/app/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            importBan(THREE_PACKAGE, MSG_THREE_PACKAGE),
            importBan(ZOD_PACKAGE, MSG_ZOD_PACKAGE),
          ],
        },
      ],
      "no-restricted-syntax": ["error", dynamicImportBan(THREE_PACKAGE, MSG_THREE_PACKAGE)],
    },
  },
  {
    // The one module that configures and re-exports Zod.
    name: "boundaries/zod-wrapper",
    files: ["src/lib/zod.ts"],
    rules: { "no-restricted-imports": "off" },
  },
];
