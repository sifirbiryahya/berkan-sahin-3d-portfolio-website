import type { Vec3 } from "@/lib/geometry";

import { GARDEN_DISTRICT } from "./garden";
import { GYM_DISTRICT } from "./gym";
import { LUNAPARK_DISTRICT } from "./lunapark";
import { TRUNK_PATHS } from "./paths";
import { PARK_DISTRICT } from "./park";
import { PIER_DISTRICT } from "./pier";
import {
  DISTRICT_IDS,
  type District,
  type DistrictGate,
  type DistrictId,
  type GroundBox,
} from "./types";

export * from "./types";
export { PATH_STYLE, PROMENADE_BOX, TRUNK_PATHS } from "./paths";
export { CONNECTOR_OVERLAP_M, DISTRICT_BUDGET, GATE_CLEARANCE_M } from "./shared";
export { DISTRICT_SHELL } from "./shell";

/**
 * The district registry (docs/adr/0019). Everything the rest of the world needs to know about the
 * districts is derived here from their data files: where one may walk, where the gates are, where
 * the terrain has to be flat and where the character stands when "go to the district" is asked.
 */
export const DISTRICTS: Record<DistrictId, District> = {
  garden: GARDEN_DISTRICT,
  park: PARK_DISTRICT,
  lunapark: LUNAPARK_DISTRICT,
  gym: GYM_DISTRICT,
  pier: PIER_DISTRICT,
};

export const DISTRICT_LIST: readonly District[] = DISTRICT_IDS.map((id) => DISTRICTS[id]);

/** The districts that are walkable, listed and built (the others are only reserved). */
export const OPEN_DISTRICTS: readonly District[] = DISTRICT_LIST.filter((d) => d.open);

/** Gate and walking numbers shared by every district. */
export const DISTRICT_GATE = {
  /** "Go to the district" ends this far inside the gate. */
  approachM: 3,
  /** The walkable floor stays this far inside the fence line (the fence's own thickness and more). */
  wallInsetM: 0.6,
} as const;

/** Which way one faces walking in through a gate (degrees, 0 = +z, 90 = +x). */
const INWARD_YAW_DEG: Record<DistrictGate["side"], number> = {
  north: 0,
  south: 180,
  west: 90,
  east: -90,
};

export interface GatePose {
  /** In the gap, on the fence line. */
  point: Vec3;
  /** Inside the district, where a walk "to the district" ends. */
  approach: Vec3;
  /** Facing into the district. */
  yawDeg: number;
}

/** Where a gate is: its gap on the fence line, the point inside it and the inward heading. */
export function gatePose(district: District, gate: DistrictGate): GatePose {
  const { bounds } = district;
  const point: Vec3 =
    gate.side === "north"
      ? { x: gate.at, y: 0, z: bounds.minZ }
      : gate.side === "south"
        ? { x: gate.at, y: 0, z: bounds.maxZ }
        : gate.side === "west"
          ? { x: bounds.minX, y: 0, z: gate.at }
          : { x: bounds.maxX, y: 0, z: gate.at };
  const yawDeg = INWARD_YAW_DEG[gate.side];
  const yaw = (yawDeg * Math.PI) / 180;
  const approach: Vec3 = {
    x: point.x + Math.sin(yaw) * DISTRICT_GATE.approachM,
    y: 0,
    z: point.z + Math.cos(yaw) * DISTRICT_GATE.approachM,
  };
  return { point, approach, yawDeg };
}

/** The main gate of a district (its first): where "go to the district" walks to. */
export function mainGate(district: District): GatePose {
  const gate = district.gates[0];
  if (!gate) throw new Error(`District ${district.id} has no gate`);
  return gatePose(district, gate);
}

export function boxContains(box: GroundBox, point: { x: number; z: number }, margin = 0): boolean {
  return (
    point.x >= box.minX - margin &&
    point.x <= box.maxX + margin &&
    point.z >= box.minZ - margin &&
    point.z <= box.maxZ + margin
  );
}

/** Distance on the ground from a point to a box (0 inside it). */
export function distanceToBox(box: GroundBox, x: number, z: number): number {
  const dx = Math.max(box.minX - x, 0, x - box.maxX);
  const dz = Math.max(box.minZ - z, 0, z - box.maxZ);
  return Math.hypot(dx, dz);
}

/** The district a ground point is in (open or not), or null. */
export function districtAt(point: { x: number; z: number }): District | null {
  // A plain loop: the scene asks every frame.
  for (const district of DISTRICT_LIST) {
    if (boxContains(district.bounds, point)) return district;
  }
  return null;
}

/** A walkable box of the outdoor world (docs/adr/0019). */
export interface WalkBox extends GroundBox {
  id: string;
  /** May reach past the coast (the pier). */
  overWater: boolean;
}

function inset(box: GroundBox, by: number): GroundBox {
  return { minX: box.minX + by, maxX: box.maxX - by, minZ: box.minZ + by, maxZ: box.maxZ - by };
}

/** The walkable floor of a district and the connectors of its gates. */
export function districtWalkBoxes(district: District): WalkBox[] {
  const { overWater } = district;
  return [
    {
      id: `district:${district.id}`,
      overWater,
      ...inset(district.bounds, DISTRICT_GATE.wallInsetM),
    },
    ...district.gates.map((gate) => ({
      id: `gate:${district.id}:${gate.id}`,
      overWater,
      ...gate.connector,
    })),
  ];
}

/** Every walkable box besides the square: the trunk paths and what the open districts add. */
export function outdoorWalkBoxes(districts: readonly District[] = OPEN_DISTRICTS): WalkBox[] {
  return [
    ...TRUNK_PATHS.map((path) => ({ id: path.id, overWater: false, ...path.box })),
    ...districts.flatMap(districtWalkBoxes),
  ];
}

/**
 * Every box of land the districts and paths take up, open or reserved: the hills are flattened
 * there and no forest grows there, so a district that opens later finds its ground ready.
 */
export const RESERVED_LAND: readonly GroundBox[] = [
  ...TRUNK_PATHS.map((path) => path.box),
  ...DISTRICT_LIST.filter((district) => !district.overWater).flatMap((district) => [
    district.bounds,
    ...district.gates.map((gate) => gate.connector),
  ]),
];

/** The paths drawn on the ground: the trunk and the connectors of the open districts' gates. */
export function drawnPaths(districts: readonly District[] = OPEN_DISTRICTS): GroundBox[] {
  return [
    ...TRUNK_PATHS.map((path) => path.box),
    ...districts
      .filter((district) => !district.overWater)
      .flatMap((district) => district.gates.map((gate) => gate.connector)),
  ];
}
