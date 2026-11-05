import { BLOCKED, cellCol, cellIndex, cellRow, isFree, type NavGrid } from "./grid";

const NEIGHBOURS: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/**
 * Blocks every free cell that is not part of the largest connected free region. A small pocket
 * (two cells squeezed between a tree and the shore, say) could otherwise swallow a click and leave
 * the character with no way there. Connectivity is 4-way, which is exactly what A* can walk: a
 * diagonal step needs both orthogonal neighbours free anyway. Returns how many cells were blocked.
 */
export function keepLargestRegion(grid: NavGrid): number {
  const total = grid.cols * grid.rows;
  const region = new Int32Array(total).fill(-1);
  const sizes: number[] = [];

  for (let seed = 0; seed < total; seed += 1) {
    if (region[seed] !== -1 || !isFree(grid, cellCol(grid, seed), cellRow(grid, seed))) continue;
    const id = sizes.length;
    let size = 0;
    const stack = [seed];
    for (let cell = stack.pop(); cell !== undefined; cell = stack.pop()) {
      if (region[cell] !== -1) continue;
      region[cell] = id;
      size += 1;
      const col = cellCol(grid, cell);
      const row = cellRow(grid, cell);
      for (const [dCol, dRow] of NEIGHBOURS) {
        if (isFree(grid, col + dCol, row + dRow))
          stack.push(cellIndex(grid, col + dCol, row + dRow));
      }
    }
    sizes.push(size);
  }

  const largest = sizes.indexOf(Math.max(...sizes));
  let removed = 0;
  for (let cell = 0; cell < total; cell += 1) {
    const id = region[cell] ?? -1;
    if (id !== -1 && id !== largest) {
      grid.blocked[cell] = BLOCKED;
      removed += 1;
    }
  }
  return removed;
}
