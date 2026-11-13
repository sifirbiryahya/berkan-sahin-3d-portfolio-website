import type { District, DistrictSide, GroundBox } from "./types";

/**
 * Numbers every district shares: the default cost limit of one district's build (docs/adr/0019:
 * the budget holds for the scene seen from any point, so each district stays a small share of it)
 * and the widths of the paths that join them.
 */
export const DISTRICT_BUDGET: District["budget"] = { drawCalls: 25, triangles: 30_000 };

/**
 * A gate's path is narrower than its gap by this much on each side: the navigation agent's body
 * radius plus its skin (`NAV.agent`, checked by a test), so the character's body never brushes the
 * gate posts (the walkable box's edges get no clearance of their own, only obstacles do).
 */
export const GATE_CLEARANCE_M = 0.5;

/**
 * How far a connector reaches into the district behind its gate and into the path it starts from,
 * so the walkable boxes overlap (no seam of blocked cells between them).
 */
export const CONNECTOR_OVERLAP_M = 2;

/**
 * The connector of a gate: a box as wide as the gap less `GATE_CLEARANCE_M` on each side, centred
 * on the gap, from just inside
 * the district (`CONNECTOR_OVERLAP_M` behind the fence line) out to `to`, the coordinate where it
 * meets the path or the square it comes from (x for an east or west gate, z for a north or south one).
 */
export function gateConnector(
  bounds: GroundBox,
  side: DistrictSide,
  at: number,
  gapWidth: number,
  to: number,
): GroundBox {
  const half = gapWidth / 2 - GATE_CLEARANCE_M;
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
