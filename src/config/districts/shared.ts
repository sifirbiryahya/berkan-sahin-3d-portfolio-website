import type { District, DistrictSide, GroundBox } from "./types";

/**
 * Numbers every district shares: the default cost limit of one district's build (docs/adr/0019:
 * the budget holds for the scene seen from any point, so each district stays a small share of it)
 * and the widths of the paths that join them.
 */
export const DISTRICT_BUDGET: District["budget"] = { drawCalls: 25, triangles: 30_000 };

/** Width of a path leading to a gate (the trunk paths have their own). */
export const CONNECTOR_WIDTH_M = 5;

/**
 * How far a connector reaches into the district behind its gate and into the path it starts from,
 * so the walkable boxes overlap (no seam of blocked cells between them).
 */
export const CONNECTOR_OVERLAP_M = 2;

/**
 * The connector of a gate: a box `CONNECTOR_WIDTH_M` wide, centred on the gap, from just inside
 * the district (`CONNECTOR_OVERLAP_M` behind the fence line) out to `to`, the coordinate where it
 * meets the path or the square it comes from (x for an east or west gate, z for a north or south one).
 */
export function gateConnector(
  bounds: GroundBox,
  side: DistrictSide,
  at: number,
  to: number,
): GroundBox {
  const half = CONNECTOR_WIDTH_M / 2;
  switch (side) {
    case "north":
      return {
        minX: at - half,
        maxX: at + half,
        minZ: to,
        maxZ: bounds.minZ + CONNECTOR_OVERLAP_M,
      };
    case "south":
      return {
        minX: at - half,
        maxX: at + half,
        minZ: bounds.maxZ - CONNECTOR_OVERLAP_M,
        maxZ: to,
      };
    case "west":
      return {
        minX: to,
        maxX: bounds.minX + CONNECTOR_OVERLAP_M,
        minZ: at - half,
        maxZ: at + half,
      };
    case "east":
      return {
        minX: bounds.maxX - CONNECTOR_OVERLAP_M,
        maxX: to,
        minZ: at - half,
        maxZ: at + half,
      };
  }
}
