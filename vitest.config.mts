import { fileURLToPath } from "node:url";

import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  resolve: {
    tsconfigPaths: true,
    alias: {
      // `server-only` throws outside a React Server environment; tests import server modules.
      "server-only": fileURLToPath(new URL("./tests/stubs/server-only.ts", import.meta.url)),
    },
  },
  test: {
    coverage: {
      provider: "v8",
      // Test-first pure logic only (ADR-0006, ADR-0008): grid, A*, movement, picking, camera maths.
      include: [
        "src/three/navigation/**/*.ts",
        "src/three/movement/**/*.ts",
        "src/three/input/*.ts",
        "src/three/character/animationState.ts",
        "src/three/character/crossfade.ts",
        "src/three/character/playerSim.ts",
        "src/three/character/pose.ts",
        "src/three/character/gesture.ts",
        "src/three/character/rig.ts",
        "src/three/camera/rigMath.ts",
        "src/three/camera/framing.ts",
        "src/three/camera/closeUp.ts",
        "src/three/camera/zoomControl.ts",
        "src/three/character/beaconMath.ts",
        "src/lib/labelLayout.ts",
        "src/config/navigation.ts",
        "src/store/navigation.ts",
        "src/three/doors/doorMotion.ts",
        "src/three/labels/projectLabel.ts",
        "src/three/interaction/spawn.ts",
        "src/three/interaction/walkPlan.ts",
        "src/store/sequence.ts",
        "src/three/transition/choreography.ts",
        "src/components/scene/transitionRunner.ts",
        "src/components/scene/linkIntercept.ts",
        "src/three/world/stagedBuild.ts",
        "src/three/world/loadProgress.ts",
        "src/three/world/worldBuildCache.ts",
        "src/three/world/cloudDrift.ts",
        "src/three/builders/cloudLayout.ts",
        "src/lib/loadingDisplay.ts",
        "src/lib/settingsStorage.ts",
        "src/lib/simpleMode.ts",
        "src/lib/motionPreference.ts",
        "src/config/quality.ts",
        "src/lib/focusTrap.ts",
        "src/store/settings.ts",
        "src/three/builders/roomLayout.ts",
        "src/three/builders/mountainShape.ts",
        "src/three/builders/parts/houseAo.ts",
        "src/three/geometry/ao.ts",
        "src/three/geometry/math.ts",
        "src/three/geometry/noise.ts",
        "src/three/geometry/slice.ts",
        // The walkable interior (docs/adr/0013).
        "src/store/room.ts",
        "src/three/rooms/roomGrid.ts",
        "src/three/rooms/walkPreset.ts",
        "src/three/rooms/zone.ts",
        "src/three/rooms/roomPick.ts",
        "src/three/rooms/roomBuildCache.ts",
        "src/three/rooms/screenLayout.ts",
        "src/three/camera/roomRigMath.ts",
        "src/components/scene/sceneView.ts",
        "src/components/scene/roomAnnouncement.ts",
        "src/lib/screenSummary.ts",
        "src/lib/contactLinks.ts",
      ],
      exclude: ["**/*.test.ts", "src/three/navigation/gridFixtures.ts"],
      reporter: ["text-summary", "text"],
      thresholds: { lines: 90, statements: 90, functions: 90, branches: 90 },
    },
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          environment: "node",
          include: ["src/**/*.test.ts", "tests/**/*.test.ts"],
          // The first ESLint run in tests/lint loads the whole project config (slow when cold).
          testTimeout: 30_000,
        },
      },
      {
        extends: true,
        test: {
          name: "dom",
          environment: "jsdom",
          include: ["src/**/*.test.tsx"],
          setupFiles: ["./vitest.setup.dom.ts"],
        },
      },
    ],
  },
});
