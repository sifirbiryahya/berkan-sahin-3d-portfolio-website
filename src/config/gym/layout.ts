import { GYM_DISTRICT } from "../districts/gym";
import type { GroundBox } from "../districts/types";
import { PALETTE } from "../palette";

/**
 * The open-air gym's ground plan (stage 12D, docs/adr/0019): a rubber platform with a low painted
 * steel rail and openings north (the gate path), south (the arrival) and east (the walk to the
 * pier), a path from the gate to the north opening and a boardwalk from the east opening towards
 * the pier gate. World coordinates, metres (the camera looks north, -z; +x east, towards the sea;
 * +z south). The beach itself is the district's sand floor; nothing stands in the pier corridor
 * (`GYM_PIER_CORRIDOR`).
 */

export const GYM_BOUNDS: GroundBox = GYM_DISTRICT.bounds;

/** Iron gym palette: matte black frames, gunmetal and chrome, rubber black floor, brick red and safety orange accents. */
export const GYM_COLORS = {
  black: PALETTE.charcoal,
  gunmetal: PALETTE.gunmetal,
  chrome: PALETTE.chrome,
  steel: PALETTE.steel,
  brick: PALETTE.brick,
  safety: PALETTE.safety,
  white: PALETTE.bone,
  rubber: "#3b4045",
  /** The hall's lighter concrete grey: the dark machines stand out on it. */
  hallFloor: "#6f7376",
  hallGap: "#4c5053",
  rubberLine: PALETTE.steel,
  cushion: PALETTE.rubberBlack,
  boardwalk: "#b9976a",
  path: "#d8d0c0",
} as const;

/** The rubber platform the equipment stands on. */
export const GYM_PLATFORM = {
  box: { minX: 2, maxX: 20, minZ: 55, maxZ: 72 } satisfies GroundBox,
  /**
   * The rubber's top over the world's ground. The district's sand floor lies 1 cm over it
   * (`DISTRICT_SHELL.floorLift`), so this is 1 cm over the sand: a hair, so the character walks over
   * it without a step, but enough that it does not flicker against the sand. The new gear stands on
   * it (`itemSink`'s lift).
   */
  lift: 0.02,
  color: GYM_COLORS.rubber,
  /**
   * The rubber tiles: thin gaps between them (the dark floor shows through) and a slightly
   * different shade each, picked by a fixed pattern. The tile edge is per quality tier (`GymDetail`).
   */
  tiles: {
    gapM: 0.014,
    /** The dark base under the tiles lies this far under their top (still over the sand floor). */
    underlayDropM: 0.004,
    seed: 41,
    gapColor: PALETTE.rubberBlack,
    shades: [GYM_COLORS.rubber, "#42474c", "#373c40", "#3f4449"] as readonly string[],
    /**
     * Zones in another rubber (the conditioning area, as on a real floor): tiles whose middle lies
     * in a zone take its shades. Dark brick red, so the zones read apart from the arrival camera.
     */
    zones: [
      {
        id: "conditioning",
        box: { minX: 2, maxX: 20, minZ: 66, maxZ: 72 } satisfies GroundBox,
        shades: ["#5c2c28", "#64302c", "#552925", "#602e2a"] as readonly string[],
      },
    ],
  },
  /** A painted line round the inside of the platform. */
  line: { color: GYM_COLORS.rubberLine, width: 0.14, inset: 0.45, lift: 0.024 },
  /**
   * The rail round it: posts at most `postSpacingM` apart, a top rail and a middle one. Openings are
   * gaps in it: `from`/`to` along the side (x for north and south, z for east).
   */
  rail: {
    height: 0.95,
    middleHeight: 0.48,
    postSize: 0.11,
    barSize: 0.07,
    postSpacingM: 2.6,
    postColor: GYM_COLORS.black,
    barColor: GYM_COLORS.gunmetal,
    /**
     * A warm bulb on top of every post (the glass batch, so they shine at night): the platform's
     * outline stays readable in the dark.
     */
    bulb: { radiusM: 0.045, liftM: 0.06, color: PALETTE.warmWhite },
    /** The rail's thickness as a navigation obstacle. */
    solidDepthM: 0.2,
  },
  openings: {
    north: { from: 11, to: 15 },
    south: { from: 9, to: 13 },
    east: { from: 66, to: 72 },
  },
} as const;

/** One straight run of the rail (a gap-free stretch of one side). */
export interface RailRun {
  id: string;
  /** True: it runs along x at the fixed `at` (z); false: along z at the fixed `at` (x). */
  alongX: boolean;
  at: number;
  from: number;
  to: number;
}

/** The runs of the rail: each side of the platform cut open at its opening. */
function railRuns(): RailRun[] {
  const { box, openings } = GYM_PLATFORM;
  return [
    { id: "west", alongX: false, at: box.minX, from: box.minZ, to: box.maxZ },
    { id: "north-west", alongX: true, at: box.minZ, from: box.minX, to: openings.north.from },
    { id: "north-east", alongX: true, at: box.minZ, from: openings.north.to, to: box.maxX },
    { id: "south-west", alongX: true, at: box.maxZ, from: box.minX, to: openings.south.from },
    { id: "south-east", alongX: true, at: box.maxZ, from: openings.south.to, to: box.maxX },
    { id: "east", alongX: false, at: box.maxX, from: box.minZ, to: openings.east.from },
  ];
}

export const GYM_RAIL_RUNS: readonly RailRun[] = railRuns();

/** A strip of path or boardwalk on the ground. */
export interface GymStrip extends GroundBox {
  id: string;
  color: string;
}

/** Paths: from the gate to the platform's north opening, and the boardwalk towards the pier. */
export const GYM_PATHS = {
  lift: 0.02,
  strips: [
    {
      id: "gate",
      minX: 11.5,
      maxX: 14.5,
      minZ: GYM_BOUNDS.minZ,
      maxZ: GYM_PLATFORM.box.minZ,
      color: GYM_COLORS.path,
    },
    {
      id: "boardwalk",
      minX: GYM_PLATFORM.box.maxX,
      maxX: GYM_BOUNDS.maxX - 0.6,
      minZ: 66,
      maxZ: 72,
      color: GYM_COLORS.boardwalk,
    },
  ] satisfies readonly GymStrip[],
} as const;

/**
 * The corridor to the pier gate that stays free of obstacles (stage 12E: the pier's gate connector
 * runs at z about 69 from x about 22 on): a unit test walks the grid through it.
 */
export const GYM_PIER_CORRIDOR: GroundBox = { minX: 20, maxX: 28, minZ: 66, maxZ: 72 };

/** Pads and decor keep this far from the district's edge. */
export const GYM_EDGE_MARGIN_M = 1;
