// =====================================================
// COVERAGE PATH GENERATION
// =====================================================
//
// Optimised obstacle-aware coverage.
//
// NORMAL COVERAGE
// ---------------
// 1. Sweep the map row-by-row in a serpentine pattern.
// 2. Avoid obstacles completely.
// 3. Use shortest-path connectors when required.
// 4. Cover every reachable free cell.
//
// ADAPTIVE COVERAGE
// -----------------
// 1. Start from the robot's CURRENT position.
// 2. Preserve the current sweep direction.
// 3. Continue the current row whenever possible.
// 4. Move systematically to the next uncovered row/segment.
// 5. Previously visited cells may be used for travelling.
// 6. Previously visited cells are NOT counted as new targets.
// 7. Newly detected obstacles are never entered.
// 8. BFS is used only for safe movement between segments.
//
// =====================================================


// =====================================================
// CHECK WHETHER A CELL IS INSIDE THE GRID
// =====================================================

const isInsideGrid = (
  grid,
  row,
  col
) => {

  return (
    Array.isArray(grid) &&
    grid.length > 0 &&
    Array.isArray(grid[0]) &&
    row >= 0 &&
    col >= 0 &&
    row < grid.length &&
    col < grid[0].length
  );

};


// =====================================================
// CHECK WHETHER A CELL IS FREE
// =====================================================

const isFree = (
  grid,
  row,
  col
) => {

  return (
    isInsideGrid(
      grid,
      row,
      col
    ) &&
    Number(grid[row][col]) !== 1
  );

};


// =====================================================
// NORMALISE START POSITION
// =====================================================

const findValidStart = (
  grid,
  start
) => {

  const startRow =
    Number(start?.[0]);

  const startCol =
    Number(start?.[1]);

  // ===================================================
  // USE PROVIDED START IF IT IS FREE
  // ===================================================

  if (
    isFree(
      grid,
      startRow,
      startCol
    )
  ) {

    return [
      startRow,
      startCol,
    ];

  }

  // ===================================================
  // OTHERWISE FIND FIRST FREE CELL
  // ===================================================

  for (
    let row = 0;
    row < grid.length;
    row++
  ) {

    for (
      let col = 0;
      col < grid[0].length;
      col++
    ) {

      if (
        isFree(
          grid,
          row,
          col
        )
      ) {

        return [
          row,
          col,
        ];

      }

    }

  }

  return null;

};


// =====================================================
// SHORTEST PATH BETWEEN TWO FREE CELLS
// =====================================================
//
// BFS is used only as a SAFE CONNECTOR.
//
// It is NOT the coverage algorithm.
//
// =====================================================

const findShortestPath = (
  grid,
  start,
  end
) => {

  if (
    !Array.isArray(start) ||
    start.length !== 2 ||
    !Array.isArray(end) ||
    end.length !== 2
  ) {

    return [];

  }

  const startRow =
    Number(start[0]);

  const startCol =
    Number(start[1]);

  const endRow =
    Number(end[0]);

  const endCol =
    Number(end[1]);

  if (
    !isFree(
      grid,
      startRow,
      startCol
    ) ||
    !isFree(
      grid,
      endRow,
      endCol
    )
  ) {

    return [];

  }

  if (
    startRow === endRow &&
    startCol === endCol
  ) {

    return [
      [
        startRow,
        startCol,
      ],
    ];

  }

  const queue = [];

  let queueIndex = 0;

  const visited =
    Array.from(
      { length: grid.length },
      () =>
        Array(
          grid[0].length
        ).fill(false)
    );

  const parent =
    Array.from(
      { length: grid.length },
      () =>
        Array(
          grid[0].length
        ).fill(null)
    );

  // ===================================================
  // Direction order
  //
  // RIGHT
  // DOWN
  // LEFT
  // UP
  //
  // This keeps connectors reasonably predictable.
  // ===================================================

  const directions = [
    [0, 1],
    [1, 0],
    [0, -1],
    [-1, 0],
  ];

  queue.push([
    startRow,
    startCol,
  ]);

  visited[startRow][startCol] =
    true;

  while (
    queueIndex < queue.length
  ) {

    const [
      row,
      col
    ] =
      queue[queueIndex++];

    for (
      const [
        dr,
        dc
      ] of directions
    ) {

      const nextRow =
        row + dr;

      const nextCol =
        col + dc;

      if (
        !isFree(
          grid,
          nextRow,
          nextCol
        )
      ) {

        continue;

      }

      if (
        visited[nextRow][nextCol]
      ) {

        continue;

      }

      visited[nextRow][nextCol] =
        true;

      parent[nextRow][nextCol] = [
        row,
        col,
      ];

      // ===============================================
      // DESTINATION REACHED
      // ===============================================

      if (
        nextRow === endRow &&
        nextCol === endCol
      ) {

        const path = [];

        let current = [
          endRow,
          endCol,
        ];

        while (
          current !== null
        ) {

          path.push([
            current[0],
            current[1],
          ]);

          current =
            parent[
              current[0]
            ][
              current[1]
            ];

        }

        path.reverse();

        return path;

      }

      queue.push([
        nextRow,
        nextCol,
      ]);

    }

  }

  return [];

};


// =====================================================
// ADD PATH WITHOUT DUPLICATING CONNECTION CELL
// =====================================================

const appendPath = (
  mainPath,
  newPath
) => {

  if (
    !Array.isArray(newPath) ||
    newPath.length === 0
  ) {

    return;

  }

  if (
    mainPath.length === 0
  ) {

    for (
      const cell of newPath
    ) {

      mainPath.push([
        cell[0],
        cell[1],
      ]);

    }

    return;

  }

  // ===================================================
  // SKIP FIRST CELL BECAUSE IT IS ALREADY CURRENT
  // ===================================================

  for (
    let i = 1;
    i < newPath.length;
    i++
  ) {

    mainPath.push([
      newPath[i][0],
      newPath[i][1],
    ]);

  }

};


// =====================================================
// BUILD SERPENTINE TARGET ORDER
// =====================================================

const buildSerpentineTargets = (
  grid,
  excludedSet = new Set()
) => {

  const targets = [];

  for (
    let row = 0;
    row < grid.length;
    row++
  ) {

    const leftToRight =
      row % 2 === 0;

    const startCol =
      leftToRight
        ? 0
        : grid[0].length - 1;

    const endCol =
      leftToRight
        ? grid[0].length
        : -1;

    const step =
      leftToRight
        ? 1
        : -1;

    for (
      let col = startCol;
      col !== endCol;
      col += step
    ) {

      if (
        !isFree(
          grid,
          row,
          col
        )
      ) {

        continue;

      }

      const key =
        `${row},${col}`;

      if (
        excludedSet.has(key)
      ) {

        continue;

      }

      targets.push([
        row,
        col,
      ]);

    }

  }

  return targets;

};


// =====================================================
// FIND NEAREST REACHABLE TARGET
// =====================================================

const findNearestReachableTarget = (
  grid,
  current,
  remainingTargets
) => {

  if (
    !Array.isArray(current) ||
    remainingTargets.length === 0
  ) {

    return null;

  }

  let bestTarget = null;

  let bestPath = null;

  for (
    const target of remainingTargets
  ) {

    const candidatePath =
      findShortestPath(
        grid,
        current,
        target
      );

    if (
      candidatePath.length === 0
    ) {

      continue;

    }

    if (
      bestPath === null ||
      candidatePath.length <
        bestPath.length
    ) {

      bestTarget = target;

      bestPath =
        candidatePath;

    }

  }

  if (
    !bestTarget
  ) {

    return null;

  }

  return {
    target:
      bestTarget,

    path:
      bestPath,
  };

};


// =====================================================
// STORE VISITED CELLS IN A SET
// =====================================================

const buildVisitedSet = (
  grid,
  alreadyVisited
) => {

  const visited =
    new Set();

  if (
    !Array.isArray(alreadyVisited)
  ) {

    return visited;

  }

  for (
    const cell of alreadyVisited
  ) {

    if (
      !Array.isArray(cell) ||
      cell.length !== 2
    ) {

      continue;

    }

    const row =
      Number(cell[0]);

    const col =
      Number(cell[1]);

    if (
      isInsideGrid(
        grid,
        row,
        col
      )
    ) {

      visited.add(
        `${row},${col}`
      );

    }

  }

  return visited;

};


// =====================================================
// OPTIMISED NORMAL COVERAGE BUILDER
// =====================================================
//
// This is the existing normal coverage strategy.
//
// IMPORTANT:
// Keep this independent from adaptive coverage so
// adaptive improvements do not change the normal route.
//
// =====================================================

const buildOptimisedCoveragePath = (
  grid,
  start,
  alreadyVisited = []
) => {

  const validStart =
    findValidStart(
      grid,
      start
    );

  if (
    !validStart
  ) {

    return {
      path: [],
      targets: [],
    };

  }

  const previousVisited =
    buildVisitedSet(
      grid,
      alreadyVisited
    );

  const orderedTargets =
    buildSerpentineTargets(
      grid,
      previousVisited
    );

  if (
    orderedTargets.length === 0
  ) {

    return {
      path: [
        validStart,
      ],
      targets: [],
    };

  }

  const remainingTargets =
    orderedTargets.map(
      (cell) => [
        cell[0],
        cell[1],
      ]
    );

  const path = [];

  let current = [
    validStart[0],
    validStart[1],
  ];

  path.push([
    current[0],
    current[1],
  ]);

  const actualTargets = [];

  const targetSet =
    new Set();

  // ===================================================
  // COVER TARGETS
  // ===================================================

  while (
    remainingTargets.length > 0
  ) {

    let targetIndex = -1;

    let connectionPath = [];

    // =================================================
    // FIRST:
    // Follow serpentine order.
    // =================================================

    for (
      let i = 0;
      i < remainingTargets.length;
      i++
    ) {

      const candidate =
        remainingTargets[i];

      const candidatePath =
        findShortestPath(
          grid,
          current,
          candidate
        );

      if (
        candidatePath.length > 0
      ) {

        targetIndex = i;

        connectionPath =
          candidatePath;

        break;

      }

    }

    // =================================================
    // FALLBACK:
    // Nearest reachable target.
    // =================================================

    if (
      targetIndex === -1
    ) {

      const nearest =
        findNearestReachableTarget(
          grid,
          current,
          remainingTargets
        );

      if (
        !nearest
      ) {

        break;

      }

      targetIndex =
        remainingTargets.findIndex(
          (cell) =>
            cell[0] ===
              nearest.target[0] &&
            cell[1] ===
              nearest.target[1]
        );

      connectionPath =
        nearest.path;

    }

    const target =
      remainingTargets[
        targetIndex
      ];

    appendPath(
      path,
      connectionPath
    );

    const targetKey =
      `${target[0]},${target[1]}`;

    if (
      !targetSet.has(
        targetKey
      )
    ) {

      targetSet.add(
        targetKey
      );

      actualTargets.push([
        target[0],
        target[1],
      ]);

    }

    current = [
      target[0],
      target[1],
    ];

    remainingTargets.splice(
      targetIndex,
      1
    );

  }

  // ===================================================
  // FINAL SAFETY FILTER
  // ===================================================

  const safePath =
    path.filter(
      (cell) => {

        if (
          !Array.isArray(cell) ||
          cell.length !== 2
        ) {

          return false;

        }

        const row =
          Number(cell[0]);

        const col =
          Number(cell[1]);

        return isFree(
          grid,
          row,
          col
        );

      }
    );

  // ===================================================
  // REMOVE CONSECUTIVE DUPLICATES
  // ===================================================

  const optimisedPath = [];

  for (
    const cell of safePath
  ) {

    if (
      optimisedPath.length === 0
    ) {

      optimisedPath.push([
        cell[0],
        cell[1],
      ]);

      continue;

    }

    const previous =
      optimisedPath[
        optimisedPath.length - 1
      ];

    if (
      previous[0] === cell[0] &&
      previous[1] === cell[1]
    ) {

      continue;

    }

    optimisedPath.push([
      cell[0],
      cell[1],
    ]);

  }

  return {
    path:
      optimisedPath,

    targets:
      actualTargets,
  };

};


// =====================================================
// BUILD A SINGLE ROW'S UNCOVERED SEGMENTS
// =====================================================
//
// Example:
//
// → → → X → →
//
// becomes:
//
// [uncovered cells before X]
// [uncovered cells after X]
//
// Previously visited cells are NOT targets.
//
// Obstacles split the row into separate segments.
//
// =====================================================

const buildRowSegments = (
  grid,
  row,
  direction,
  visitedSet
) => {

  const segments = [];

  const cols = [];

  // ===================================================
  // BUILD COLUMN ORDER
  // ===================================================

  if (
    direction === "RIGHT"
  ) {

    for (
      let col = 0;
      col < grid[0].length;
      col++
    ) {

      cols.push(col);

    }

  } else {

    for (
      let col =
        grid[0].length - 1;
      col >= 0;
      col--
    ) {

      cols.push(col);

    }

  }

  let currentSegment = [];

  for (
    const col of cols
  ) {

    // =================================================
    // OBSTACLE
    //
    // Finish current segment.
    // =================================================

    if (
      !isFree(
        grid,
        row,
        col
      )
    ) {

      if (
        currentSegment.length > 0
      ) {

        segments.push(
          currentSegment
        );

        currentSegment = [];

      }

      continue;

    }

    const key =
      `${row},${col}`;

    // =================================================
    // PREVIOUSLY VISITED
    //
    // Not a new target.
    //
    // But it can still be used as a connector.
    // =================================================

    if (
      visitedSet.has(key)
    ) {

      if (
        currentSegment.length > 0
      ) {

        segments.push(
          currentSegment
        );

        currentSegment = [];

      }

      continue;

    }

    currentSegment.push([
      row,
      col,
    ]);

  }

  if (
    currentSegment.length > 0
  ) {

    segments.push(
      currentSegment
    );

  }

  return segments;

};


// =====================================================
// FIND BEST SEGMENT CONNECTION
// =====================================================
//
// Finds the closest safe path from current robot
// position to one of the candidate cells in a segment.
//
// =====================================================

const findBestSegmentConnection = (
  grid,
  current,
  segment
) => {

  if (
    !Array.isArray(segment) ||
    segment.length === 0
  ) {

    return null;

  }

  let best = null;

  // ===================================================
  // Check every cell in the segment.
  //
  // The segment itself is ordered in the desired
  // sweep direction.
  //
  // We prefer the earliest cell when distances tie.
  // ===================================================

  for (
    let i = 0;
    i < segment.length;
    i++
  ) {

    const target =
      segment[i];

    const path =
      findShortestPath(
        grid,
        current,
        target
      );

    if (
      path.length === 0
    ) {

      continue;

    }

    if (
      best === null ||
      path.length < best.path.length
    ) {

      best = {
        target,
        path,
        index: i,
      };

    }

  }

  return best;

};


// =====================================================
// DETERMINE ADAPTIVE START DIRECTION
// =====================================================
//
// The robot's current horizontal movement is used when
// possible.
//
// If the robot is currently at the beginning/end of a
// row, we infer direction from the normal serpentine
// pattern for that row.
//
// =====================================================

const determineAdaptiveDirection = (
  grid,
  current
) => {

  const row =
    Number(current[0]);

  const col =
    Number(current[1]);

  const width =
    grid[0].length;

  // ===================================================
  // If current position is on an edge, use the natural
  // serpentine direction for that row.
  // ===================================================

  if (
    col === 0
  ) {

    return "RIGHT";

  }

  if (
    col === width - 1
  ) {

    return "LEFT";

  }

  // ===================================================
  // Interior position.
  //
  // Use the row's normal serpentine direction.
  // ===================================================

  return (
    row % 2 === 0
      ? "RIGHT"
      : "LEFT"
  );

};


// =====================================================
// GET ROWS IN ADAPTIVE ORDER
// =====================================================
//
// The important difference from the old implementation:
//
// We DO NOT restart from row 0.
//
// We start at the robot's CURRENT row and then continue
// outward through the remaining rows.
//
// =====================================================

const buildAdaptiveRowOrder = (
  grid,
  currentRow,
  direction
) => {

  const rows = [];

  // ===================================================
  // First process the current row.
  // ===================================================

  rows.push(currentRow);

  // ===================================================
  // Then process rows below the current position.
  //
  // This matches the normal top-to-bottom coverage
  // progression when the robot has reached a later row.
  // ===================================================

  for (
    let row = currentRow + 1;
    row < grid.length;
    row++
  ) {

    rows.push(row);

  }

  // ===================================================
  // If there are rows above that still contain
  // uncovered cells, process them afterwards.
  //
  // This is a recovery mechanism for obstacles that
  // caused the robot to leave a previous row unfinished.
  // ===================================================

  for (
    let row = 0;
    row < currentRow;
    row++
  ) {

    rows.push(row);

  }

  return rows;

};


// =====================================================
// ADAPTIVE COVERAGE BUILDER
// =====================================================
//
// This is intentionally SEPARATE from
// buildOptimisedCoveragePath().
//
// Therefore normal coverage behaviour remains unchanged.
//
// =====================================================

const buildAdaptiveCoveragePath = (
  grid,
  start,
  alreadyVisited = []
) => {

  const validStart =
    findValidStart(
      grid,
      start
    );

  if (
    !validStart
  ) {

    return {
      path: [],
      targets: [],
    };

  }

  // ===================================================
  // PREVIOUSLY COVERED CELLS
  // ===================================================

  const visitedSet =
    buildVisitedSet(
      grid,
      alreadyVisited
    );

  // ===================================================
  // CURRENT POSITION
  // ===================================================

  let current = [
    validStart[0],
    validStart[1],
  ];

  const path = [];

  path.push([
    current[0],
    current[1],
  ]);

  const targets = [];

  const targetSet =
    new Set();

  // ===================================================
  // DETERMINE CURRENT SWEEP DIRECTION
  // ===================================================

  let direction =
    determineAdaptiveDirection(
      grid,
      current
    );

  // ===================================================
  // ROW ORDER
  // ===================================================

  const rowOrder =
    buildAdaptiveRowOrder(
      grid,
      current[0],
      direction
    );

  // ===================================================
  // PROCESS EACH ROW
  // ===================================================

  for (
    let rowIndex = 0;
    rowIndex < rowOrder.length;
    rowIndex++
  ) {

    const row =
      rowOrder[rowIndex];

    // =================================================
    // CURRENT ROW DIRECTION
    //
    // We alternate direction after every row.
    //
    // However, the FIRST row keeps the robot's current
    // sweep direction.
    // =================================================

    let rowDirection;

    if (
      rowIndex === 0
    ) {

      rowDirection =
        direction;

    } else {

      rowDirection =
        rowIndex % 2 === 1
          ? (
              direction === "RIGHT"
                ? "LEFT"
                : "RIGHT"
            )
          : direction;

    }

    // =================================================
    // BUILD UNCOVERED SEGMENTS
    // =================================================

    const segments =
      buildRowSegments(
        grid,
        row,
        rowDirection,
        visitedSet
      );

    if (
      segments.length === 0
    ) {

      continue;

    }

    // =================================================
    // PROCESS SEGMENTS
    // =================================================

    const remainingSegments =
      segments.map(
        (segment) =>
          segment.map(
            (cell) => [
              cell[0],
              cell[1],
            ]
          )
      );

    while (
      remainingSegments.length > 0
    ) {

      let bestSegmentIndex = -1;

      let bestConnection = null;

      // ===============================================
      // FIRST TRY:
      // Preserve sweep order as much as possible.
      //
      // We check segments in their natural order.
      // ===============================================

      for (
        let i = 0;
        i < remainingSegments.length;
        i++
      ) {

        const connection =
          findBestSegmentConnection(
            grid,
            current,
            remainingSegments[i]
          );

        if (
          !connection
        ) {

          continue;

        }

        // =============================================
        // Prefer the first segment when its connection
        // is reasonably direct.
        //
        // This prevents the robot from jumping across
        // the map merely to save a few cells.
        // =============================================

        if (
          bestConnection === null
        ) {

          bestSegmentIndex = i;

          bestConnection =
            connection;

          continue;

        }

        // =============================================
        // If another segment is significantly closer,
        // use it.
        //
        // This helps around obstacles.
        // =============================================

        if (
          connection.path.length + 2 <
          bestConnection.path.length
        ) {

          bestSegmentIndex = i;

          bestConnection =
            connection;

        }

      }

      // ===============================================
      // NO REACHABLE SEGMENT
      // ===============================================

      if (
        bestSegmentIndex === -1 ||
        !bestConnection
      ) {

        break;

      }

      // ===============================================
      // MOVE TO SEGMENT
      // ===============================================

      appendPath(
        path,
        bestConnection.path
      );

      current = [
        bestConnection.target[0],
        bestConnection.target[1],
      ];

      // ===============================================
      // COVER THE SEGMENT
      //
      // Start from the connected cell and then continue
      // in the segment's sweep direction.
      // ===============================================

      const selectedSegment =
        remainingSegments[
          bestSegmentIndex
        ];

      const targetIndex =
        selectedSegment.findIndex(
          (cell) =>
            cell[0] ===
              bestConnection.target[0] &&
            cell[1] ===
              bestConnection.target[1]
        );

      // ===============================================
      // If the connection reached an interior cell,
      // cover forward first.
      // ===============================================

      if (
        targetIndex !== -1
      ) {

        for (
          let i = targetIndex;
          i < selectedSegment.length;
          i++
        ) {

          const cell =
            selectedSegment[i];

          const rowValue =
            Number(cell[0]);

          const colValue =
            Number(cell[1]);

          if (
            !isFree(
              grid,
              rowValue,
              colValue
            )
          ) {

            continue;

          }

          const key =
            `${rowValue},${colValue}`;

          if (
            visitedSet.has(key)
          ) {

            continue;

          }

          path.push([
            rowValue,
            colValue,
          ]);

          visitedSet.add(key);

          if (
            !targetSet.has(key)
          ) {

            targetSet.add(key);

            targets.push([
              rowValue,
              colValue,
            ]);

          }

          current = [
            rowValue,
            colValue,
          ];

        }

        // =============================================
        // If the robot connected to an interior point,
        // cover the cells before it afterwards.
        //
        // This prevents leaving a small uncovered part
        // behind the robot.
        // =============================================

        for (
          let i = targetIndex - 1;
          i >= 0;
          i--
        ) {

          const cell =
            selectedSegment[i];

          const rowValue =
            Number(cell[0]);

          const colValue =
            Number(cell[1]);

          if (
            !isFree(
              grid,
              rowValue,
              colValue
            )
          ) {

            continue;

          }

          const key =
            `${rowValue},${colValue}`;

          if (
            visitedSet.has(key)
          ) {

            continue;

          }

          const connector =
            findShortestPath(
              grid,
              current,
              [
                rowValue,
                colValue,
              ]
            );

          if (
            connector.length === 0
          ) {

            continue;

          }

          appendPath(
            path,
            connector
          );

          current = [
            rowValue,
            colValue,
          ];

          visitedSet.add(key);

          if (
            !targetSet.has(key)
          ) {

            targetSet.add(key);

            targets.push([
              rowValue,
              colValue,
            ]);

          }

        }

      }

      // ===============================================
      // REMOVE COMPLETED SEGMENT
      // ===============================================

      remainingSegments.splice(
        bestSegmentIndex,
        1
      );

    }

  }

  // ===================================================
  // RECOVERY PASS
  // ===================================================
  //
  // If some reachable free cells were not covered
  // because an obstacle split the map into unusual
  // regions, find them without entering obstacles.
  //
  // ===================================================

  const remainingTargets = [];

  for (
    let row = 0;
    row < grid.length;
    row++
  ) {

    for (
      let col = 0;
      col < grid[0].length;
      col++
    ) {

      if (
        !isFree(
          grid,
          row,
          col
        )
      ) {

        continue;

      }

      const key =
        `${row},${col}`;

      if (
        visitedSet.has(key)
      ) {

        continue;

      }

      remainingTargets.push([
        row,
        col,
      ]);

    }

  }

  // ===================================================
  // COVER RECOVERY CELLS
  // ===================================================

  while (
    remainingTargets.length > 0
  ) {

    let bestIndex = -1;

    let bestPath = null;

    for (
      let i = 0;
      i < remainingTargets.length;
      i++
    ) {

      const candidatePath =
        findShortestPath(
          grid,
          current,
          remainingTargets[i]
        );

      if (
        candidatePath.length === 0
      ) {

        continue;

      }

      if (
        bestPath === null ||
        candidatePath.length <
          bestPath.length
      ) {

        bestIndex = i;

        bestPath =
          candidatePath;

      }

    }

    if (
      bestIndex === -1 ||
      !bestPath
    ) {

      break;

    }

    appendPath(
      path,
      bestPath
    );

    current = [
      remainingTargets[
        bestIndex
      ][0],
      remainingTargets[
        bestIndex
      ][1],
    ];

    const key =
      `${current[0]},${current[1]}`;

    visitedSet.add(key);

    if (
      !targetSet.has(key)
    ) {

      targetSet.add(key);

      targets.push([
        current[0],
        current[1],
      ]);

    }

    remainingTargets.splice(
      bestIndex,
      1
    );

  }

  // ===================================================
  // FINAL SAFETY FILTER
  // ===================================================

  const safePath =
    path.filter(
      (cell) => {

        if (
          !Array.isArray(cell) ||
          cell.length !== 2
        ) {

          return false;

        }

        const row =
          Number(cell[0]);

        const col =
          Number(cell[1]);

        return isFree(
          grid,
          row,
          col
        );

      }
    );

  // ===================================================
  // REMOVE CONSECUTIVE DUPLICATES
  // ===================================================

  const optimisedPath = [];

  for (
    const cell of safePath
  ) {

    if (
      optimisedPath.length === 0
    ) {

      optimisedPath.push([
        cell[0],
        cell[1],
      ]);

      continue;

    }

    const previous =
      optimisedPath[
        optimisedPath.length - 1
      ];

    if (
      previous[0] === cell[0] &&
      previous[1] === cell[1]
    ) {

      continue;

    }

    optimisedPath.push([
      cell[0],
      cell[1],
    ]);

  }

  return {
    path:
      optimisedPath,

    targets:
      targets,
  };

};


// =====================================================
// ORIGINAL COVERAGE GENERATION
// =====================================================
//
// IMPORTANT:
// Normal coverage continues using the existing
// optimised serpentine algorithm.
//
// =====================================================

const generateCoveragePath = (
  grid,
  start
) => {

  if (
    !Array.isArray(grid) ||
    grid.length === 0 ||
    !Array.isArray(grid[0])
  ) {

    return {
      path: [],
      visited: [],
    };

  }

  const result =
    buildOptimisedCoveragePath(
      grid,
      start,
      []
    );

  // ===================================================
  // UNIQUE CELLS ACTUALLY COVERED
  // ===================================================

  const visitedSet =
    new Set();

  const visitedCells = [];

  for (
    const cell of result.path
  ) {

    if (
      !Array.isArray(cell) ||
      cell.length !== 2
    ) {

      continue;

    }

    const row =
      Number(cell[0]);

    const col =
      Number(cell[1]);

    if (
      !isFree(
        grid,
        row,
        col
      )
    ) {

      continue;

    }

    const key =
      `${row},${col}`;

    if (
      visitedSet.has(key)
    ) {

      continue;

    }

    visitedSet.add(key);

    visitedCells.push([
      row,
      col,
    ]);

  }

  console.log(
    "✅ Optimised coverage path generated."
  );

  console.log(
    "Path length:",
    result.path.length
  );

  console.log(
    "Unique coverage cells:",
    visitedCells.length
  );

  return {
    path:
      result.path,

    visited:
      visitedCells,
  };

};


// =====================================================
// ADAPTIVE COVERAGE GENERATION
// =====================================================
//
// Used when a new obstacle is detected.
//
// This version uses a dedicated adaptive sweep planner.
//
// IMPORTANT:
// Previously visited cells:
//
//     CAN be used for travelling.
//
// Previously visited cells:
//
//     DO NOT count as new targets.
//
// New obstacles:
//
//     CAN NEVER appear in the path.
//
// =====================================================

const generateAdaptiveCoveragePath = (
  grid,
  start,
  alreadyVisited = []
) => {

  if (
    !Array.isArray(grid) ||
    grid.length === 0 ||
    !Array.isArray(grid[0])
  ) {

    return {
      path: [],
      targets: [],
    };

  }

  const result =
    buildAdaptiveCoveragePath(
      grid,
      start,
      alreadyVisited
    );

  // ===================================================
  // PREVIOUSLY VISITED CELLS
  // ===================================================

  const previousVisited =
    buildVisitedSet(
      grid,
      alreadyVisited
    );

  // ===================================================
  // FINAL TARGET FILTER
  // ===================================================

  const targets = [];

  const targetSet =
    new Set();

  for (
    const cell of result.targets
  ) {

    if (
      !Array.isArray(cell) ||
      cell.length !== 2
    ) {

      continue;

    }

    const row =
      Number(cell[0]);

    const col =
      Number(cell[1]);

    if (
      !isFree(
        grid,
        row,
        col
      )
    ) {

      continue;

    }

    const key =
      `${row},${col}`;

    if (
      previousVisited.has(key)
    ) {

      continue;

    }

    if (
      targetSet.has(key)
    ) {

      continue;

    }

    targetSet.add(key);

    targets.push([
      row,
      col,
    ]);

  }

  // ===================================================
  // FINAL PATH SAFETY FILTER
  // ===================================================

  const safePath =
    result.path.filter(
      (cell) => {

        if (
          !Array.isArray(cell) ||
          cell.length !== 2
        ) {

          return false;

        }

        const row =
          Number(cell[0]);

        const col =
          Number(cell[1]);

        return isFree(
          grid,
          row,
          col
        );

      }
    );

  // ===================================================
  // REMOVE CONSECUTIVE DUPLICATES
  // ===================================================

  const optimisedPath = [];

  for (
    const cell of safePath
  ) {

    if (
      optimisedPath.length === 0
    ) {

      optimisedPath.push([
        cell[0],
        cell[1],
      ]);

      continue;

    }

    const previous =
      optimisedPath[
        optimisedPath.length - 1
      ];

    if (
      previous[0] === cell[0] &&
      previous[1] === cell[1]
    ) {

      continue;

    }

    optimisedPath.push([
      cell[0],
      cell[1],
    ]);

  }

  // ===================================================
  // LOGGING
  // ===================================================

  console.log(
    "🔄 Optimised adaptive coverage path generated."
  );

  console.log(
    "Path length:",
    optimisedPath.length
  );

  console.log(
    "Remaining target cells:",
    targets.length
  );

  console.log(
    "Starting from:",
    start
  );

  // ===================================================
  // RETURN
  // ===================================================

  return {
    path:
      optimisedPath,

    targets:
      targets,
  };

};


// =====================================================
// EXPORT
// =====================================================

module.exports = {
  generateCoveragePath,
  generateAdaptiveCoveragePath,
};