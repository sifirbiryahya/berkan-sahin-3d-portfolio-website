import { degToRad, type Vec3 } from "@/lib/geometry";

import { HOUSE, HOUSE_VARIANTS } from "./builders";
import { outdoorWalkBoxes, type WalkBox } from "./districts";
import { isHouseId, type HouseId } from "./routes";
import {
  ALL_LANTERNS,
  ALL_PLANTERS,
  BENCHES,
  BUSHES,
  FLOWER_BEDS,
  FLOWER_BUSHES,
  LANTERN,
  PLANTER,
  PROP_SOLID_RADIUS,
  ROSE_BUSHES,
  TREE,
  TREES,
  MARKET_STALLS,
  WELLS,
  type PropSpot,
} from "./props";
import { gardenObstacles } from "./garden";
import { gymObstacles } from "./gym";
import { lunaparkObstacles } from "./lunapark";
import { parkObstacles } from "./park";
import { pierObstacles } from "./pier";
import { treehouseObstacle } from "./treehouse";
import { PIER } from "./scenery";
import type { SquareTarget } from "./squareLife";
import {
  COAST_X,
  FOUNTAIN,
  HOUSE_PLACEMENTS,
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
  /** A click on a house means the house, not the lawn behind it: its click volume is this much taller than roof and walls (chimney, eaves). */
  houseClickMarginM: 0.8,
} as const;

/** The walkable region of the square: a disc around the plaza, cut off by the coast. */
export interface WalkArea {
  center: Vec3;
  radius: number;
  /** The character's centre may not go beyond this x (the sea side). */
  maxX: number;
}

/**
 * A rectangular walkable region: the floor of a room (docs/adr/0013). Its edges are walls or the
 * open front, so the rectangle is already the region of the character's centre.
 */
export interface RectWalkArea {
  kind: "rect";
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/**
 * The walkable region of the outdoor world (docs/adr/0019): the square's disc and a set of boxes
 * (the paths and the open districts). A point is walkable when it lies in any of them; the disc and
 * every box that is not `overWater` stop at the disc's `maxX` (the coast).
 */
export interface UnionWalkArea {
  kind: "union";
  disc: WalkArea;
  boxes: readonly WalkBox[];
}

/** Any region the grid can be built for. */
export type AnyWalkArea = WalkArea | RectWalkArea | UnionWalkArea;

export function isRectArea(area: AnyWalkArea): area is RectWalkArea {
  return "kind" in area && area.kind === "rect";
}

export function isUnionArea(area: AnyWalkArea): area is UnionWalkArea {
  return "kind" in area && area.kind === "union";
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

/** The square's own disc (the animals keep to it). */
export const PLAZA_WALK_AREA: WalkArea = deriveWalkArea(PLAZA, COAST_X);

/** Where the character may walk outdoors: the square, the paths and the open districts. */
export const WALK_AREA: UnionWalkArea = {
  kind: "union",
  disc: PLAZA_WALK_AREA,
  boxes: outdoorWalkBoxes(),
};

export interface WalkBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** The smallest rectangle that contains the walkable region (the grid covers exactly this). */
export function walkBounds(area: WalkArea | UnionWalkArea): WalkBounds {
  if (!isUnionArea(area)) {
    return {
      minX: area.center.x - area.radius,
      maxX: Math.min(area.center.x + area.radius, area.maxX),
      minZ: area.center.z - area.radius,
      maxZ: area.center.z + area.radius,
    };
  }
  const bounds = walkBounds(area.disc);
  for (const box of area.boxes) {
    bounds.minX = Math.min(bounds.minX, box.minX);
    bounds.maxX = Math.max(
      bounds.maxX,
      box.overWater ? box.maxX : Math.min(box.maxX, area.disc.maxX),
    );
    bounds.minZ = Math.min(bounds.minZ, box.minZ);
    bounds.maxZ = Math.max(bounds.maxZ, box.maxZ);
  }
  return bounds;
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
  base: [
    ...OBSTACLES,
    ...parkObstacles(),
    ...gardenObstacles(),
    ...gymObstacles(),
    ...lunaparkObstacles(),
    ...pierObstacles(),
    treehouseObstacle(),
  ],
  pier: PIER,
  props: [
    { kind: "tree-round", spots: TREES.round, radiusM: TREE.trunk.radiusBottom, scaled: true },
    { kind: "tree-cypress", spots: TREES.cypress, radiusM: TREE.trunk.radiusBottom, scaled: true },
    { kind: "tree-pine", spots: TREES.pine, radiusM: TREE.trunk.radiusBottom, scaled: true },
    { kind: "bush", spots: BUSHES, radiusM: PROP_SOLID_RADIUS.bush, scaled: true },
    { kind: "flower-bush", spots: FLOWER_BUSHES, radiusM: PROP_SOLID_RADIUS.bush, scaled: true },
    { kind: "rose-bush", spots: ROSE_BUSHES, radiusM: PROP_SOLID_RADIUS.rose, scaled: true },
    { kind: "bench", spots: BENCHES, radiusM: PROP_SOLID_RADIUS.bench, scaled: false },
    { kind: "well", spots: WELLS, radiusM: PROP_SOLID_RADIUS.well, scaled: true },
    { kind: "market-stall", spots: MARKET_STALLS, radiusM: PROP_SOLID_RADIUS.stall, scaled: false },
    { kind: "flower-bed", spots: FLOWER_BEDS, radiusM: PROP_SOLID_RADIUS.bed, scaled: true },
    {
      kind: "planter",
      spots: ALL_PLANTERS,
      radiusM: PLANTER.pot.radiusTop + PLANTER.pot.rim,
      scaled: false,
    },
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
  | { kind: "box"; rect: RectObstacle; heightM: number; houseId: HouseId }
  | {
      kind: "cylinder";
      circle: CircleObstacle;
      heightM: number;
      /** A seat or an animal (stage 11): a click on it means "go and use it", not the ground. */
      target?: SquareTarget;
    };

const HOUSE_ID_PREFIX = "house:";

/**
 * How high a house stands to a click ray: its walls, the roof rise over the ridge span and a little
 * margin for the chimney and the eaves. The roof pitch and the storey height are the builder's own
 * (`HOUSE`), so a taller variant raises its click volume with it.
 */
export function houseClickHeightM(id: HouseId): number {
  const variant = HOUSE_VARIANTS[id];
  const { width, depth } = HOUSE_PLACEMENTS[id].footprint;
  const wallTop = variant.floors * HOUSE.storeyHeight;
  // The ridge runs along z (the span is the width) or along x (the span is the depth); a hip roof
  // always spans its short side.
  const span =
    variant.roof === "hip" ? Math.min(width, depth) : variant.roofAxis === "z" ? width : depth;
  const rise = (span / 2) * Math.tan(degToRad(HOUSE.roof.pitchDeg));
  return wallTop + HOUSE.roof.lift + rise + NAV.houseClickMarginM;
}

/** The houses and the fountain of the obstacle list as volumes (same placements, no new numbers). */
export function deriveClickVolumes(source: NavSource): ClickVolume[] {
  return source.base.flatMap((obstacle): ClickVolume[] => {
    if (obstacle.kind === "rect" && obstacle.id.startsWith(HOUSE_ID_PREFIX)) {
      const houseId = obstacle.id.slice(HOUSE_ID_PREFIX.length);
      if (!isHouseId(houseId)) return [];
      return [{ kind: "box", rect: obstacle, heightM: houseClickHeightM(houseId), houseId }];
    }
    if (obstacle.kind === "circle" && obstacle.id === "fountain") {
      const circle: CircleObstacle = { ...obstacle, radius: FOUNTAIN.basinRadius };
      return [{ kind: "cylinder", circle, heightM: FOUNTAIN.pillarHeight }];
    }
    return [];
  });
}

export const CLICK_VOLUMES: readonly ClickVolume[] = deriveClickVolumes(NAV_SOURCE);
