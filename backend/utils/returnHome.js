
/**
 * Find the shortest obstacle-free path from the robot's
 * current position to its original home position.
 *
 * Movement is restricted to four directions:
 * up, down, left and right.
 *
 * Grid convention:
 * 0 = free cell
 * 1 = blocked cell
 *
 * The returned path includes both the starting cell
 * and the destination cell.
 */

const findReturnHomePath = (grid, currentPosition, homePosition) => {
  if (
    !Array.isArray(grid) ||
    grid.length === 0 ||
    !Array.isArray(currentPosition) ||
    !Array.isArray(homePosition) ||
    currentPosition.length !== 2 ||
    homePosition.length !== 2
  ) {
    return [];
  }

  const rows = grid.length;
  const cols = grid[0]?.length || 0;

  if (
    cols === 0 ||
    !grid.every(
      (row) => Array.isArray(row) && row.length === cols
    )
  ) {
    return [];
  }

  const [startRow, startCol] = currentPosition.map(Number);
  const [homeRow, homeCol] = homePosition.map(Number);

  const isInsideGrid = (row, col) =>
    Number.isInteger(row) &&
    Number.isInteger(col) &&
    row >= 0 &&
    col >= 0 &&
    row < rows &&
    col < cols;

  if (
    !isInsideGrid(startRow, startCol) ||
    !isInsideGrid(homeRow, homeCol)
  ) {
    return [];
  }

  // The robot may be standing on a cell that has just
  // been marked blocked. Its current cell remains a
  // valid starting point for replanning.
  if (Number(grid[homeRow][homeCol]) === 1) {
    return [];
  }

  const directions = [
    [-1, 0], // Up
    [1, 0],  // Down
    [0, -1], // Left
    [0, 1],  // Right
  ];

  const queue = [[startRow, startCol]];

  const visited = Array.from(
    { length: rows },
    () => Array(cols).fill(false)
  );

  const parent = Array.from(
    { length: rows },
    () => Array(cols).fill(null)
  );

  visited[startRow][startCol] = true;

  let found = false;
  let queueIndex = 0;

  while (queueIndex < queue.length) {
    const [row, col] = queue[queueIndex++];

    if (row === homeRow && col === homeCol) {
      found = true;
      break;
    }

    for (const [dr, dc] of directions) {
      const nextRow = row + dr;
      const nextCol = col + dc;

      if (!isInsideGrid(nextRow, nextCol)) {
        continue;
      }

      if (visited[nextRow][nextCol]) {
        continue;
      }

      if (Number(grid[nextRow][nextCol]) === 1) {
        continue;
      }

      visited[nextRow][nextCol] = true;

      parent[nextRow][nextCol] = [row, col];

      queue.push([nextRow, nextCol]);
    }
  }

  if (!found) {
    return [];
  }

  // Reconstruct the shortest path.
  const path = [];

  let current = [homeRow, homeCol];

  while (current !== null) {
    path.push(current);

    const [row, col] = current;

    if (row === startRow && col === startCol) {
      break;
    }

    current = parent[row][col];
  }

  path.reverse();

  return path;
};

module.exports = {
  findReturnHomePath,
};
