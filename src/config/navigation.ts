import type { Vec3 } from "@/lib/geometry";

import { ALL_LANTERNS, ALL_PLANTERS, LANTERN, PLANTER, TREE, TREES, type PropSpot } from "./props";
import { PIER } from "./scenery";
import {
  COAST_X,
  FOUNTAIN,
  OBSTACLES,
  PLAZA,
  type CircleObstacle,
  type RectObstacle,
} from "./world";

/**
 * Where the character may walk, derived from the layout in `world.ts`, `scenery.ts` and `props.ts`.
 * Nothing here is typed in per object: move a house, the fountain, the pier or a tree there and the
 * obstacle list (and with it the navigation grid in `src/three/navigation`) follows (ADR-0008).
 * Metres; +x east (sea), +z south (towards the camera).
 */

export type NavObstacle = RectObstacle | CircleObstacle;

export const NAV = {
  /** Edge of one navigation grid cell. */
  cellSizeM: 0.4,
  agent: {
    /** Half the width of the character's body. */
    radiusM: 0.35,
    /** Extra clearance so the body never grazes a wall. */
    skinM: 0.15,
  },
  /** The walkable disc reaches this far beyond the cobbled plaza (onto the lawn). */
  walkMarginM: 6,
  /** The character stops this far before the quay edge (the fence and quay lanterns stand there). */
  shoreMarginM: 2,
  /** A right click on a house means the house, not the lawn behind it: houses are this tall to a ray. */
  houseClickHeightM: 9,
} as const;

/** The walkable region: a disc around the plaza, cut off by the coast. */
export interface WalkArea {
  center: Vec3;
  radius: number;
  /** The character's centre may not go beyond this x (the sea side). */
  maxX: number;
}

export function deriveWalkArea(
  plaza: { center: Vec3; radius: number },
  coastX: number,
  margins: { walkMarginM: number; shoreMarginM: number } = NAV,
): WalkArea {
  return {
    center: plaza.center,
    radius: plaza.radius + margins.walkMarginM,
    maxX: coastX - margins.shoreMarginM,
  };
}

export const WALK_AREA: WalkArea = deriveWalkArea(PLAZA, COAST_X);

export interface WalkBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** The smallest rectangle that contains the walkable region (the grid covers exactly this). */
export function walkBounds(area: WalkArea): WalkBounds {
  return {
    minX: area.center.x - area.radius,
    maxX: Math.min(area.center.x + area.radius, area.maxX),
    minZ: area.center.z - area.radius,
    maxZ: area.center.z + area.radius,
  };
}

export const WALK_BOUNDS: WalkBounds = walkBounds(WALK_AREA);

/** A family of small round obstacles (tree trunks, planters, lanterns) standing at prop spots. */
export interface PropObstacleSource {
  kind: string;
  spots: readonly PropSpot[];
  /** Radius of the solid part at scale 1. */
  radiusM: number;
  /** True when a spot's `scale` grows the radius too. */
  scaled: boolean;
}

export interface PierSpec {
  startX: number;
  endX: number;
  z: number;
  width: number;
}

export interface NavSource {
  /** Houses and the fountain (`OBSTACLES` in world.ts). */
  base: readonly NavObstacle[];
  pier: PierSpec;
  props: readonly PropObstacleSource[];
}

export const NAV_SOURCE: NavSource = {
  base: OBSTACLES,
  pier: PIER,
  props: [
    { kind: "tree-round", spots: TREES.round, radiusM: TREE.trunk.radiusBottom, scaled: true },
    { kind: "tree-cypress", spots: TREES.cypress, radiusM: TREE.trunk.radiusBottom, scaled: true },
    { kind: "planter", spots: ALL_PLANTERS, radiusM: PLANTER.bush.radius, scaled: false },
    // The base is a square: its half diagonal reaches every corner.
    {
      kind: "lantern",
      spots: ALL_LANTERNS,
      radiusM: (LANTERN.base.size / 2) * Math.SQRT2,
      scaled: false,
    },
  ],
};

/**
 * Every solid object as a shape: the base obstacles, the pier deck (a rectangle) and one circle per
 * prop. The sea side is not an obstacle but the edge of the walkable region (`WalkArea.maxX`).
 */
export function deriveNavObstacles(source: NavSource): NavObstacle[] {
  const { pier } = source;
  const pierDeck: RectObstacle = {
    kind: "rect",
    id: "pier",
    center: { x: (pier.startX + pier.endX) / 2, y: 0, z: pier.z },
    yawDeg: 0,
    width: pier.endX - pier.startX,
    depth: pier.width,
  };
  const props = source.props.flatMap((family) =>
    family.spots.map((spot, index): CircleObstacle => ({
      kind: "circle",
      id: `${family.kind}:${index}`,
      center: { x: spot.x, y: 0, z: spot.z },
      radius: family.radiusM * (family.scaled ? (spot.scale ?? 1) : 1),
    })),
  );
  return [...source.base, pierDeck, ...props];
}

export const NAV_OBSTACLES: readonly NavObstacle[] = deriveNavObstacles(NAV_SOURCE);

/** A solid the click ray can hit before the ground: a house box or the fountain's cylinder. */
export type ClickVolume =
  | { kind: "box"; rect: RectObstacle; heightM: number }
  | { kind: "cylinder"; circle: CircleObstacle; heightM: number };

/** The houses and the fountain of the obstacle list as volumes (same placements, no new numbers). */
export function deriveClickVolumes(source: NavSource): ClickVolume[] {
  return source.base.flatMap((obstacle): ClickVolume[] => {
    if (obstacle.kind === "rect" && obstacle.id.startsWith("house:")) {
      return [{ kind: "box", rect: obstacle, heightM: NAV.houseClickHeightM }];
    }
    if (obstacle.kind === "circle" && obstacle.id === "fountain") {
      const circle: CircleObstacle = { ...obstacle, radius: FOUNTAIN.basinRadius };
      return [{ kind: "cylinder", circle, heightM: FOUNTAIN.pillarHeight }];
    }
    return [];
  });
}

export const CLICK_VOLUMES: readonly ClickVolume[] = deriveClickVolumes(NAV_SOURCE);
