import type { GroundBox } from "../districts/types";

/**
 * The fun fair's stone paths (stage 19B), apart from the ground plan (`layout.ts`) so the district's
 * own config can read them: they are patches of its floor. World coordinates, metres, sRGB hex.
 */
export const LUNAPARK_PATH = {
  /** Clearly darker than the floor, a warm grey-brown stone; still light under the character. */
  color: "#a89478",
  /** The path lies this far over the ground (a hair over the floor, so it never fights it). */
  heightM: 0.03,
  /**
   * The kerb along a path's two long sides (none where paths meet): stones a little higher and
   * paler than it, of the floor's own cobbles (so the night lights both alike).
   */
  kerb: { widthM: 0.24, heightM: 0.09, color: "#f4ead0" },
  /**
   * From the gate to the carousel's garden and from the garden to the arrival and beyond; west to
   * the wheel and the ship; east in front of the fun house and the tent. `along`: x or z, the way
   * the path runs.
   */
  runs: [
    { id: "entry", along: "z", box: { minX: -42.4, maxX: -37.6, minZ: 50, maxZ: 73 } },
    { id: "arrival", along: "z", box: { minX: -42.4, maxX: -37.6, minZ: 95, maxZ: 119 } },
    { id: "wheel", along: "x", box: { minX: -65, maxX: -49, minZ: 71.2, maxZ: 74.2 } },
    { id: "wheel-in", along: "z", box: { minX: -60.2, maxX: -56.8, minZ: 67.8, maxZ: 71.2 } },
    { id: "ship", along: "x", box: { minX: -52, maxX: -42.4, minZ: 105.6, maxZ: 108.4 } },
    { id: "east", along: "x", box: { minX: -37.6, maxX: -10, minZ: 113.6, maxZ: 117 } },
  ] satisfies readonly { id: string; along: "x" | "z"; box: GroundBox }[],
} as const;

/** The kerbs' footprints: a strip over each long side of every path. */
export function lunaparkKerbBoxes(): GroundBox[] {
  const half = LUNAPARK_PATH.kerb.widthM / 2;
  return LUNAPARK_PATH.runs.flatMap(({ along, box }) =>
    along === "x"
      ? [box.minZ, box.maxZ].map((z) => ({ ...box, minZ: z - half, maxZ: z + half }))
      : [box.minX, box.maxX].map((x) => ({ ...box, minX: x - half, maxX: x + half })),
  );
}
