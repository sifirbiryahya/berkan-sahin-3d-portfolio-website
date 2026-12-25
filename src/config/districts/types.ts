/**
 * The districts of the expanding world (stage 12, docs/adr/0019): large walk-in areas next to the
 * town square (a garden, a park, an open-air gym, a fun fair, a pier). Each one is plain data in its
 * own file; adding a district is a new data file plus a builder. Metres; +x east (sea), +z south.
 */

/** An axis-aligned rectangle on the ground. */
export interface GroundBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export const DISTRICT_IDS = ["garden", "park", "lunapark", "gym", "pier"] as const;
export type DistrictId = (typeof DISTRICT_IDS)[number];

export type DistrictSide = "north" | "south" | "east" | "west";

/**
 * A way into a district: a gap in its fence on one side, and the path that leads up to it from the
 * outside (`connector`, part of the walkable area while the district is open).
 */
export interface DistrictGate {
  id: string;
  side: DistrictSide;
  /** Where along the side the gap is: x for a north or south side, z for an east or west one. */
  at: number;
  width: number;
  connector: GroundBox;
}

/** Parts of a district's floor drawn over it in another colour (its paths), with the same material. */
export interface FloorPatches {
  color: string;
  /** How far above the ground they lie (over the floor, so they never fight it). */
  liftM: number;
  boxes: readonly GroundBox[];
  discs: readonly { x: number; z: number; radiusM: number; segments: number }[];
  /** Low raised stones along the paths, of the floor's material too, so they are lit like it. */
  kerbs?: { color: string; heightM: number; boxes: readonly GroundBox[] };
}

export interface DistrictShellStyle {
  /**
   * The floor laid over the whole district. `flat`: plain vertex colour (lawn, rubber); `paving`:
   * the cobble texture, tinted; `land`: the surrounding land's own colours (`landColor`, the
   * meadow's tones and forest patches) times `color`, so the floor changes only the height of the
   * ground and not its colour; `sand`: plain vertex colour like `flat`, on the sand material (the
   * night tint of the sand reaches it).
   */
  floor: { color: string; surface: "flat" | "paving" | "land" | "sand"; patches?: FloorPatches };
  /** A fence round the district with gaps at the gates. */
  fence: boolean;
}

export interface District {
  id: DistrictId;
  /** Turkish name shown on the sign, the label and in the menu. */
  label: string;
  /**
   * False while the district is only reserved: it keeps its place in the layout (and in the
   * overlap tests) but is not walkable, not listed and not built. Each sub-stage opens its own.
   */
  open: boolean;
  bounds: GroundBox;
  gates: readonly DistrictGate[];
  /**
   * Where "go to the district" ends: inside, on the camera's side of what the district holds, so
   * the camera (behind the character, looking north) has it in view (docs/adr/0019).
   */
  arrival: { x: number; z: number };
  /** True for a district that stands over the sea (the pier). */
  overWater: boolean;
  shell: DistrictShellStyle;
  /** What its build may cost (unit-tested): draw calls and triangles. */
  budget: { drawCalls: number; triangles: number };
}
