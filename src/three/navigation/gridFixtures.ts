import { BLOCKED, createGrid, type NavGrid } from "./grid";

/**
 * A grid drawn as text for tests: "#" is a blocked cell, anything else is free. Row 0 is the first
 * string; the grid starts at (0, 0) with 1 m cells, so cell (col, row) has its centre at
 * (col + 0.5, row + 0.5).
 */
export function gridFromMap(map: readonly string[], cellSize = 1): NavGrid {
  const rows = map.length;
  const cols = map[0]?.length ?? 0;
  const grid = createGrid(
    { minX: 0, minZ: 0, maxX: cols * cellSize, maxZ: rows * cellSize },
    cellSize,
  );
  map.forEach((line, row) => {
    [...line].forEach((char, col) => {
      if (char === "#") grid.blocked[row * grid.cols + col] = BLOCKED;
    });
  });
  return grid;
}
