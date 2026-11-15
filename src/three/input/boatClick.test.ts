import { describe, expect, it } from "vitest";

import { BOAT_DOCK, SEA_AREA } from "@/config/pier/boat";
import { PIER_DECK } from "@/config/pier/layout";
import { SPAWN_POINT } from "@/config/world";

import { getWorldGrid } from "../navigation/worldGrid";
import { isLandClick } from "./boatClick";

describe("a click on the ground while driving the boat", () => {
  const grid = getWorldGrid();

  it("is on land on the plaza, the pier's deck and the boarding point", () => {
    expect(isLandClick(grid, { x: SPAWN_POINT.x, z: SPAWN_POINT.z })).toBe(true);
    expect(
      isLandClick(grid, {
        x: (PIER_DECK.minX + PIER_DECK.maxX) / 2,
        z: (PIER_DECK.minZ + PIER_DECK.maxZ) / 2,
      }),
    ).toBe(true);
    expect(isLandClick(grid, BOAT_DOCK.boarding)).toBe(true);
  });

  it("is on land anywhere west of the sea the boat drives on", () => {
    expect(isLandClick(grid, { x: SEA_AREA.minX - 1, z: SEA_AREA.minZ + 50 })).toBe(true);
  });

  it("is on water at sea, and at the boat's own mooring", () => {
    expect(isLandClick(grid, { x: SEA_AREA.minX + 60, z: 0 })).toBe(false);
    expect(isLandClick(grid, { x: BOAT_DOCK.x, z: BOAT_DOCK.z })).toBe(false);
  });
});
