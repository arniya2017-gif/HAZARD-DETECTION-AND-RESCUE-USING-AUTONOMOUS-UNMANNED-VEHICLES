
 // =====================================================
 // A* PATHFINDING
 // =====================================================

function aStar(grid, start, end, blockedCells = []) {

  // ===================================================
  // VALIDATION
  // ===================================================

  if (
    !Array.isArray(grid) ||
    grid.length === 0 ||
    !Array.isArray(grid[0]) ||
    grid[0].length === 0
  ) {

    return {
      path: [],
      visited: [],
    };

  }

  if (
    !Array.isArray(start) ||
    start.length !== 2 ||
    !Array.isArray(end) ||
    end.length !== 2
  ) {

    return {
      path: [],
      visited: [],
    };

  }

  const rows =
    grid.length;

  const cols =
    grid[0].length;

  const sx =
    Number(start[0]);

  const sy =
    Number(start[1]);

  const ex =
    Number(end[0]);

  const ey =
    Number(end[1]);

  // ===================================================
  // CHECK COORDINATES
  // ===================================================

  const isInside = (
    row,
    col
  ) => {

    return (
      row >= 0 &&
      col >= 0 &&
      row < rows &&
      col < cols
    );

  };

  if (
    !isInside(sx, sy) ||
    !isInside(ex, ey)
  ) {

    return {
      path: [],
      visited: [],
    };

  }

  // ===================================================
  // HAZARD BLOCKED CELLS
  // ===================================================

  const hazardCellSet = new Set(
    Array.isArray(blockedCells)
      ? blockedCells
          .filter(
            (cell) =>
              Array.isArray(cell) &&
              cell.length === 2
          )
          .map(
            (cell) =>
              `${Number(cell[0])},${Number(cell[1])}`
          )
      : []
  );

  // ===================================================
  // OBSTACLE AND HAZARD CHECK
  // ===================================================

  const isObstacle = (
    row,
    col
  ) => {

    if (
      !isInside(row, col)
    ) {

      return true;

    }

    const isPhysicalObstacle =
      Number(grid[row][col]) === 1;

    const isHazard =
      hazardCellSet.has(
        `${row},${col}`
      );

    return (
      isPhysicalObstacle ||
      isHazard
    );

  };

  // ===================================================
  // START / END CANNOT BE OBSTACLES OR HAZARDS
  // ===================================================

  if (
    isObstacle(sx, sy) ||
    isObstacle(ex, ey)
  ) {

    console.log(
      "❌ A* start or destination is blocked by an obstacle or hazard."
    );

    return {
      path: [],
      visited: [],
    };

  }

  // ===================================================
  // A* DATA STRUCTURES
  // ===================================================

  const gCost =
    Array.from(
      { length: rows },
      () =>
        Array(cols).fill(Infinity)
    );

  const parent =
    Array.from(
      { length: rows },
      () =>
        Array(cols).fill(null)
    );

  const visited =
    Array.from(
      { length: rows },
      () =>
        Array(cols).fill(false)
    );

  const visitedOrder = [];

  const openList = [];

  // ===================================================
  // MANHATTAN HEURISTIC
  // ===================================================

  const heuristic = (
    row,
    col
  ) => {

    return (
      Math.abs(row - ex) +
      Math.abs(col - ey)
    );

  };

  // ===================================================
  // START NODE
  // ===================================================

  gCost[sx][sy] = 0;

  openList.push({

    row: sx,

    col: sy,

    gCost: 0,

    fCost:
      heuristic(sx, sy),

  });

  // ===================================================
  // MOVEMENT DIRECTIONS
  // ===================================================

  const directions = [

    [0, 1],   // RIGHT

    [1, 0],   // DOWN

    [0, -1],  // LEFT

    [-1, 0],  // UP

  ];

  // ===================================================
  // A* SEARCH
  // ===================================================

  while (
    openList.length > 0
  ) {

    // -----------------------------------------------
    // LOWEST F-COST FIRST
    // -----------------------------------------------

    openList.sort(
      (a, b) =>
        a.fCost - b.fCost
    );

    const current =
      openList.shift();

    const row =
      current.row;

    const col =
      current.col;

    // -----------------------------------------------
    // SKIP ALREADY PROCESSED NODE
    // -----------------------------------------------

    if (
      visited[row][col]
    ) {

      continue;

    }

    visited[row][col] =
      true;

    visitedOrder.push([
      row,
      col,
    ]);

    // -----------------------------------------------
    // DESTINATION REACHED
    // -----------------------------------------------

    if (
      row === ex &&
      col === ey
    ) {

      const path = [];

      let currentNode = [
        ex,
        ey,
      ];

      while (
        currentNode !== null
      ) {

        path.push(
          currentNode
        );

        const parentNode =
          parent[
            currentNode[0]
          ][
            currentNode[1]
          ];

        currentNode =
          parentNode;

      }

      path.reverse();

      // =============================================
      // FINAL SAFETY CHECK
      // =============================================

      const containsObstacle =
        path.some(
          (cell) =>
            isObstacle(
              Number(cell[0]),
              Number(cell[1])
            )
        );

      if (
        containsObstacle
      ) {

        console.log(
          "❌ A* generated an invalid path containing an obstacle or hazard."
        );

        return {
          path: [],
          visited: visitedOrder,
        };

      }

      return {
        path,
        visited:
          visitedOrder,
      };

    }

    // -----------------------------------------------
    // EXPAND NEIGHBOURS
    // -----------------------------------------------

    for (
      const [
        dr,
        dc,
      ] of directions
    ) {

      const nextRow =
        row + dr;

      const nextCol =
        col + dc;

      // ---------------------------------------------
      // BOUNDS
      // ---------------------------------------------

      if (
        !isInside(
          nextRow,
          nextCol
        )
      ) {

        continue;

      }

      // ---------------------------------------------
      // NEVER ENTER OBSTACLE OR HAZARD
      // ---------------------------------------------

      if (
        isObstacle(
          nextRow,
          nextCol
        )
      ) {

        continue;

      }

      // ---------------------------------------------
      // NEVER REPROCESS
      // ---------------------------------------------

      if (
        visited[
          nextRow
        ][
          nextCol
        ]
      ) {

        continue;

      }

      // ---------------------------------------------
      // NEW COST
      // ---------------------------------------------

      const newGCost =
        gCost[row][col] + 1;

      if (
        newGCost <
        gCost[nextRow][nextCol]
      ) {

        gCost[nextRow][nextCol] =
          newGCost;

        parent[nextRow][nextCol] =
          [
            row,
            col,
          ];

        const fCost =
          newGCost +
          heuristic(
            nextRow,
            nextCol
          );

        openList.push({

          row:
            nextRow,

          col:
            nextCol,

          gCost:
            newGCost,

          fCost:
            fCost,

        });

      }

    }

  }

  // ===================================================
  // NO PATH
  // ===================================================

  console.log(
    "❌ No valid A* rescue path found."
  );

  return {

    path: [],

    visited:
      visitedOrder,

  };

}

// =====================================================
// EXPORT
// =====================================================

module.exports = aStar;
