import { groundDistance, pointAhead, type Vec3 } from "@/lib/geometry";

import { HOUSES, type House, type HouseId } from "./routes";

/**
 * The layout of the town square, in metres (+x east / towards the sea, +y up, +z south = towards
 * the camera, so "north" is -z). Plain data: `src/three` builds the scene from it and later stages
 * (character movement, door transitions) read the same numbers.
 *
 * The values are a starting point, tuned against docs/design/01-homepage-meydan.jpg with
 * screenshots (CV left, Hakkimda back centre, Paylasimlar right near the harbour, Iletisim at the
 * right edge).
 */

/** The cobbled plaza: a disc around the fountain. The houses stand on its rim. */
export const PLAZA = { center: { x: 0, y: 0, z: 0 }, radius: 20 } as const satisfies {
  center: Vec3;
  radius: number;
};

/** Height of the walkable ground (the cobbles); characters stand and clicks land here. */
export const GROUND_Y = PLAZA.center.y;

/** Sea surface height (the plaza is at y = 0, the quay face about 0.9 m above the water). */
export const SEA_LEVEL = -0.7;

/** Where the coast runs: land lies west of this x, the harbour and the sea east of it. */
export const COAST_X = 24;

export const FOUNTAIN = {
  position: { x: 0, y: 0, z: 0 },
  basinRadius: 2.4,
  rimHeight: 1,
  pillarHeight: 3.4,
  /** Nothing may stand, and no path may run, inside this radius. */
  keepOutRadius: 4,
} as const;

/** Where the character will start (stage 5); the camera rig follows this point for now. */
export const SPAWN_POINT: Vec3 = { x: 0, y: 0, z: 6 };

/**
 * Named points on the open plaza. The scene probe publishes where each one is on the screen, so an
 * end-to-end test can click or tap the ground whatever the camera framing is (the framing depends on
 * the shape of the screen, docs/adr/0012). Both lie between the fountain and the houses, clear of
 * every obstacle (checked by a unit test), in front of the spawn point.
 */
export const GROUND_SAMPLES = {
  plazaEast: { x: 9, y: GROUND_Y, z: 3 },
  plazaWest: { x: -9, y: GROUND_Y, z: 3 },
} as const satisfies Record<string, Vec3>;

export type GroundSampleName = keyof typeof GROUND_SAMPLES;

/** How far in front of a door the "stand here" target lies. */
export const DOOR_FRONT_DISTANCE = 2.2;

export interface HousePlacement {
  position: Vec3;
  /** Turn about the vertical axis in degrees; 0 faces +z. The door is on the front (+z) side. */
  yawDeg: number;
  /** Width (x, along the facade) and depth (z, front to back) of the ground plan. */
  footprint: { width: number; depth: number };
}

/** Every house faces the fountain: yaw = the direction from the house to the plaza centre. */
export const HOUSE_PLACEMENTS: Record<HouseId, HousePlacement> = {
  cv: { position: { x: -15, y: 0, z: -7 }, yawDeg: 65, footprint: { width: 8, depth: 6 } },
  about: { position: { x: 0, y: 0, z: -17 }, yawDeg: 0, footprint: { width: 9, depth: 7 } },
  posts: { position: { x: 15, y: 0, z: -7 }, yawDeg: -65, footprint: { width: 7, depth: 6 } },
  // The one house south of the fountain: facing the fountain exactly (-121 degrees) turned its door
  // away from the camera, which looks north from the south. It is turned towards the camera side
  // of the plaza instead (door to the west-south-west), set back and made smaller, so its door is
  // visible from the start and the house does not crowd the lens.
  contact: { position: { x: 16, y: 0, z: 7 }, yawDeg: -55, footprint: { width: 5.4, depth: 4.6 } },
};

export interface WorldHouse extends House, HousePlacement {
  /** The page this house opens (same value as `href`). */
  route: House["href"];
  /** On the threshold, on the front wall. */
  doorPoint: Vec3;
  /** In front of the door, where the character stops before entering. */
  doorApproachPoint: Vec3;
}

function placeHouse(house: House): WorldHouse {
  const placement = HOUSE_PLACEMENTS[house.id];
  const doorPoint = pointAhead(placement.position, placement.yawDeg, placement.footprint.depth / 2);
  const doorApproachPoint = pointAhead(doorPoint, placement.yawDeg, DOOR_FRONT_DISTANCE);
  return { ...house, route: house.href, ...placement, doorPoint, doorApproachPoint };
}

/**
 * The four houses with their route, label, placement and door points. The door points are derived
 * (never typed in) from the same footprint the house builder uses, so they cannot drift apart.
 */
export const WORLD_HOUSES: Record<HouseId, WorldHouse> = Object.fromEntries(
  HOUSES.map((house) => [house.id, placeHouse(house)]),
) as Record<HouseId, WorldHouse>;

export const WORLD_HOUSE_LIST: readonly WorldHouse[] = HOUSES.map(
  (house) => WORLD_HOUSES[house.id],
);

/** Obstacles for later pathfinding: oriented rectangles (houses) and circles (fountain). */
export interface RectObstacle {
  kind: "rect";
  id: string;
  center: Vec3;
  yawDeg: number;
  width: number;
  depth: number;
}
export interface CircleObstacle {
  kind: "circle";
  id: string;
  center: Vec3;
  radius: number;
}

export const OBSTACLES: readonly (RectObstacle | CircleObstacle)[] = [
  ...WORLD_HOUSE_LIST.map((house): RectObstacle => ({
    kind: "rect",
    id: `house:${house.id}`,
    center: house.position,
    yawDeg: house.yawDeg,
    width: house.footprint.width,
    depth: house.footprint.depth,
  })),
  {
    kind: "circle",
    id: "fountain",
    center: FOUNTAIN.position,
    radius: FOUNTAIN.keepOutRadius,
  },
];

/** Is this ground point on the plaza disc? */
export function isOnPlaza(point: Vec3): boolean {
  return groundDistance(point, PLAZA.center) <= PLAZA.radius;
}
