const axios = require("axios");
const Project = require("../models/Project");
const robotStatus = require("../utils/robotState");

const {
  findReturnHomePath,
} = require("../utils/returnHome");

const {
  generateAdaptiveCoveragePath,
} = require("../utils/coverage");

// =====================================================
// TWO-ROBOT HELPERS
// =====================================================

const getRobotId = (req) => {
  const robotId =
    req.body?.robotId ||
    req.query?.robotId ||
    "R1";

  return ["R1", "R2"].includes(robotId)
    ? robotId
    : null;
};

const getRobotState = (robotId) => {
  return robotStatus.robots[robotId];
};

const getRobotConfig = (robotId) => {
  if (robotId === "R1") {
    return {
      ip:
        process.env.ESP32_R1_IP ||
        process.env.ESP32_IP,
      port:
        process.env.ESP32_R1_PORT ||
        process.env.ESP32_PORT ||
        80,
    };
  }

  return {
    ip: process.env.ESP32_R2_IP,
    port: process.env.ESP32_R2_PORT || 80,
  };
};

// =====================================================
// START RETURN-HOME JOURNEY
// =====================================================

const simulateReturnHomeMovement = (projectId, robotId, runId) => {
  const state = getRobotState(robotId);

  if (state.returnHomeTimer) {
    clearInterval(state.returnHomeTimer);
    state.returnHomeTimer = null;
  }

  state.returnHomeTimer = setInterval(async () => {
    try {
      if (
        state.returnHomeRunId !== runId ||
        !state.returnHomeActive
      ) {
        clearInterval(state.returnHomeTimer);
        state.returnHomeTimer = null;
        return;
      }

      const project = await Project.findById(projectId);

      if (!project) {
        throw new Error("Project not found during return-home.");
      }

      const homePosition =
        project.robotStartPositions?.[robotId];

      const currentPosition =
        getProjectRobotPosition(project, robotId);

      if (!Array.isArray(homePosition) ||
          !Array.isArray(currentPosition)) {
        throw new Error("Home or current position is unavailable.");
      }

      const [row, col] = currentPosition;
      const [homeRow, homeCol] = homePosition;

      // Stop only after physically simulated arrival at home.
      if (row === homeRow && col === homeCol) {
        clearInterval(state.returnHomeTimer);
        state.returnHomeTimer = null;

        state.returnHomeActive = false;
        state.returnHomeWaitingForReplan = false;
        state.returnHomeCurrentPosition = [...homePosition];
        state.returnHomeCurrentIndex =
          state.returnHomePath.length - 1;

        state.returnedHome = true;
        state.missionComplete = true;
        state.lastCommand = "STOP";
        state.returnHomeError = null;

        console.log(`[${robotId}] Returned to original home position.`);

        return;
      }

      const grid = project.grid.map((gridRow) =>
        gridRow.map(Number)
      );

      // Current cell is always allowed as the starting point.
      grid[row][col] = 0;

      let nextIndex = state.returnHomeCurrentIndex + 1;
      let nextPosition = state.returnHomePath[nextIndex];

      // Replan if the next cell is blocked or the path is exhausted.
      if (
        !nextPosition ||
        !grid[nextPosition[0]] ||
        grid[nextPosition[0]][nextPosition[1]] !== 0
      ) {
        const newPath = findReturnHomePath(
          grid,
          currentPosition,
          homePosition
        );

        if (!newPath.length) {
          throw new Error(
            "No safe route to the original home position exists."
          );
        }

        state.returnHomePath = newPath;
        state.returnHomeCurrentIndex = 0;

        console.log(`[${robotId}] Simulation return path replanned.`);

        return;
      }

      // Move one grid cell towards home.
      const updatedPosition = [
        Number(nextPosition[0]),
        Number(nextPosition[1]),
      ];

      saveRobotPosition(
        project,
        robotId,
        updatedPosition
      );

      await project.save();

      state.returnHomeCurrentPosition = updatedPosition;
      state.returnHomeCurrentIndex = nextIndex;

      console.log(
        `[${robotId}] Simulation return position:`,
        updatedPosition
      );

    } catch (error) {
      console.error(
        `[${robotId}] Simulation return-home error:`,
        error.message
      );

      clearInterval(state.returnHomeTimer);
      state.returnHomeTimer = null;

      state.returnHomeActive = false;
      state.returnHomeWaitingForReplan = false;
      state.lastCommand = "STOP";
      state.returnHomeError = error.message;
      state.missionComplete = false;
    }
  }, 1000);
};

const startReturnHome = async (projectId, robotId) => {
  const state = getRobotState(robotId);

  try {
    if (
      state.coverageRunning ||
      state.coverageWaitingForReplan ||
      (state.harpTakeoverTargets || []).length > 0
    ) {
      return {
        success: false,
        message: "Coverage or HARP takeover is still pending.",
      };
    }

    const project = await Project.findById(projectId);

    if (!project) {
      return {
        success: false,
        message: "Project not found.",
      };
    }

    const currentPosition = getProjectRobotPosition(
      project,
      robotId
    );

    const homePosition =
      project.robotStartPositions?.[robotId];

    if (
      !Array.isArray(currentPosition) ||
      currentPosition.length !== 2 ||
      !Array.isArray(homePosition) ||
      homePosition.length !== 2
    ) {
      return {
        success: false,
        message:
          "Current position or original home position is unavailable.",
      };
    }

    const current = currentPosition.map(Number);
    const home = homePosition.map(Number);

    const grid = project.grid.map((row) =>
      row.map(Number)
    );

    const rows = grid.length;
    const cols = rows > 0 ? grid[0].length : 0;

    const isValidCell = ([r, c]) =>
      Number.isInteger(r) &&
      Number.isInteger(c) &&
      r >= 0 &&
      r < rows &&
      c >= 0 &&
      c < cols;

    if (!isValidCell(current) || !isValidCell(home)) {
      return {
        success: false,
        message: "Current or home position is outside the grid.",
      };
    }

    console.log(`\n[${robotId}] RETURN-HOME DEBUG`);
    console.log("Current position:", current);
    console.log("Saved original home:", home);

    if (current[0] === home[0] && current[1] === home[1]) {
      console.warn(
        `[${robotId}] Current position already equals saved home. No return movement is necessary.`
      );

      return {
        success: true,
        alreadyHome: true,
        robotId,
        currentPosition: current,
        homePosition: home,
        message:
          "Robot is already at its saved home position. Check the saved starting coordinates if this is unexpected.",
      };
    }

    // Allow the robot's current cell to be traversed.
    grid[current[0]][current[1]] = 0;

    // The home cell must be free.
    if (grid[home[0]][home[1]] !== 0) {
      return {
        success: false,
        message: "The saved home position is blocked on the grid.",
      };
    }

    const returnPath = findReturnHomePath(
      grid,
      current,
      home
    );

    if (
      !Array.isArray(returnPath) ||
      returnPath.length < 2
    ) {
      state.returnHomeError =
        "A valid return route could not be generated. Check the saved home position.";

      state.lastCommand = "STOP";

      console.error(
        `[${robotId}] Invalid return path:`,
        returnPath
      );

      return {
        success: false,
        message: state.returnHomeError,
      };
    }

    // Verify that the generated path ends at the saved home.
    const finalCell = returnPath[returnPath.length - 1];

    if (
      finalCell[0] !== home[0] ||
      finalCell[1] !== home[1]
    ) {
      throw new Error(
        "Generated return path does not end at the saved home position."
      );
    }

    if (state.returnHomeTimer) {
      clearInterval(state.returnHomeTimer);
      state.returnHomeTimer = null;
    }

    state.returnHomeRunId =
      (state.returnHomeRunId || 0) + 1;

    const runId = state.returnHomeRunId;

    state.returnHomePath = returnPath;
    state.returnHomeCurrentIndex = 0;
    state.returnHomeCurrentPosition = [...current];

    state.returnHomeActive = true;
    state.returnHomeWaitingForReplan = false;
    state.returnedHome = false;
    state.returnHomeError = null;
    state.missionComplete = false;

    state.coverageRunning = false;
    state.coveragePaused = false;
    state.lastCommand = "RETURN_HOME";

    await project.save();

    const { ip, port } = getRobotConfig(robotId);

    if (state.mode === "Real Robot" && ip && state.connected) {
      const response = await axios.post(
        `http://${ip}:${port}/coverage`,
        {
          projectId,
          robotId,
          action: "RETURN_HOME",
          path: returnPath,
          start: current,
          home,
        },
        {
          timeout: 5000,
        }
      );

      if (!response.data?.success) {
        throw new Error(
          response.data?.message ||
          "ESP32 did not accept the return-home route."
        );
      }
    } else {
      state.mode = "Simulation";
      state.connected = false;

      simulateReturnHomeMovement(
        projectId,
        robotId,
        runId
      );
    }

    console.log(
      `[${robotId}] Return-home route prepared:`,
      returnPath
    );

    return {
      success: true,
      robotId,
      mode: state.mode,
      path: returnPath,
      currentPosition: current,
      homePosition: home,
      message: "Return-home route prepared.",
    };

  } catch (error) {
    if (state.returnHomeTimer) {
      clearInterval(state.returnHomeTimer);
      state.returnHomeTimer = null;
    }

    state.returnHomeActive = false;
    state.returnHomeWaitingForReplan = false;
    state.lastCommand = "STOP";
    state.returnHomeError = error.message;
    state.missionComplete = false;

    console.error(
      `[${robotId}] Return-home error:`,
      error.message
    );

    return {
      success: false,
      message: error.message,
    };
  }
};

// Get a robot's position, falling back to the legacy
// position for R1 when opening older projects.
const getProjectRobotPosition = (project, robotId) => {
  const position =
    project.robotPositions?.[robotId];

  if (
    Array.isArray(position) &&
    position.length === 2
  ) {
    return position.map(Number);
  }

  if (
    robotId === "R1" &&
    Array.isArray(project.robotPosition) &&
    project.robotPosition.length === 2
  ) {
    return project.robotPosition.map(Number);
  }

  return null;
};

const getProjectRobotHeading = (project, robotId) => {
  return (
    project.robotHeadings?.[robotId] ||
    (robotId === "R1"
      ? project.robotHeading
      : null) ||
    "NORTH"
  );
};

// Store each robot independently. Keep the legacy fields
// updated for R1 so existing single-robot UI code continues
// to work during the frontend migration.
const saveRobotPosition = (
  project,
  robotId,
  position,
  heading
) => {
  const normalisedPosition = position.map(Number);

  project.set(
    `robotPositions.${robotId}`,
    normalisedPosition
  );

  if (heading) {
    project.set(
      `robotHeadings.${robotId}`,
      heading
    );
  }

  if (robotId === "R1") {
    project.robotPosition = normalisedPosition;

    if (heading) {
      project.robotHeading = heading;
    }
  }
};

// =====================================================
// CONNECT ROBOT
// =====================================================

const connectRobot = async (req, res) => {
  const robotId = getRobotId(req);

  if (!robotId) {
    return res.status(400).json({
      success: false,
      message: "robotId must be R1 or R2.",
    });
  }

  const state = getRobotState(robotId);
  const { ip, port } = getRobotConfig(robotId);

  try {
    if (!ip) {
      state.connected = false;
      state.mode = "Simulation";

      return res.status(200).json({
        success: true,
        robotId,
        simulation: true,
        message:
          `${robotId} has no ESP32 IP configured. Running in Simulation Mode.`,
        robotStatus: state,
      });
    }

    await axios.get(
      `http://${ip}:${port}/status`,
      { timeout: 10000 }
    );

    state.connected = true;
    state.mode = "Real Robot";

    return res.status(200).json({
      success: true,
      robotId,
      simulation: false,
      message:
        `${robotId} connected to its ESP32 successfully.`,
      robotStatus: state,
    });
  } catch (error) {
    state.connected = false;
    state.mode = "Simulation";

    return res.status(200).json({
      success: true,
      robotId,
      simulation: true,
      message:
        `${robotId} ESP32 is unreachable. Falling back to Simulation Mode.`,
      robotStatus: state,
    });
  }
};

// =====================================================
// SEND SINGLE MOVEMENT COMMAND
// =====================================================

const sendCommand = async (req, res) => {
  const robotId = getRobotId(req);

  if (!robotId) {
    return res.status(400).json({
      success: false,
      message: "robotId must be R1 or R2.",
    });
  }

  const { command } = req.body;

  const validCommands = [
    "FORWARD",
    "BACKWARD",
    "LEFT",
    "RIGHT",
    "STOP",
  ];

  if (!validCommands.includes(command)) {
    return res.status(400).json({
      success: false,
      message: "A valid movement command is required.",
    });
  }

  const state = getRobotState(robotId);
  const { ip, port } = getRobotConfig(robotId);

  state.lastCommand = command;

  console.log(
    `Robot ${robotId} | Command: ${command} | Mode: ${state.mode}`
  );

  try {
    if (!ip || !state.connected) {
      state.mode = "Simulation";

      return res.status(200).json({
        success: true,
        robotId,
        simulation: true,
        message:
          `${robotId}: Simulation executed ${command}.`,
        robotStatus: state,
      });
    }

    await axios.post(
      `http://${ip}:${port}/command`,
      { command },
      { timeout: 10000 }
    );

    return res.status(200).json({
      success: true,
      robotId,
      simulation: false,
      message: `${robotId} executed ${command}.`,
      robotStatus: state,
    });
  } catch (error) {
    console.error(
      `Robot ${robotId} communication error:`,
      error.message
    );

    state.connected = false;
    state.mode = "Simulation";

    return res.status(500).json({
      success: false,
      robotId,
      message:
        `Failed to send the command to ${robotId}.`,
      error: error.message,
    });
  }
};

// =====================================================
// CHECK WHETHER A CELL IS BLOCKED
// =====================================================

const isCoverageCellBlocked = (
  project,
  row,
  col
) => {
  if (
    project.grid &&
    project.grid[row] &&
    Number(project.grid[row][col]) === 1
  ) {
    return true;
  }

  if (Array.isArray(project.obstacles)) {
    return project.obstacles.some(
      (obstacle) =>
        Array.isArray(obstacle) &&
        obstacle.length === 2 &&
        Number(obstacle[0]) === row &&
        Number(obstacle[1]) === col
    );
  }

  return false;
};

// =====================================================
// SIMULATE COVERAGE MOVEMENT
// =====================================================


const simulateCoverageMovement = async (
  projectId,
  robotId,
  runId
) => {
  const state = getRobotState(robotId);

  try {
    if (state.coverageTimer) {
      clearInterval(state.coverageTimer);
      state.coverageTimer = null;
    }

    if (state.coverageRunId !== runId) {
      return;
    }

    const initialProject = await Project.findById(projectId);

    if (
      !initialProject ||
      state.coverageRunId !== runId ||
      !state.coverageRunning
    ) {
      return;
    }

    state.coverageTimer = setInterval(async () => {
      try {
        if (
          state.coverageRunId !== runId ||
          !state.coverageRunning
        ) {
          if (state.coverageTimer) {
            clearInterval(state.coverageTimer);
            state.coverageTimer = null;
          }
          return;
        }

        // -----------------------------------------------
        // CURRENT PATH COMPLETED — CHECK HARP TAKEOVER
        // -----------------------------------------------

        if (
  state.coverageCurrentIndex >=
  state.coveragePath.length
) {
  if (state.coverageTimer) {
    clearInterval(state.coverageTimer);
    state.coverageTimer = null;
  }

  state.coverageRunning = false;
  state.coveragePaused = false;
  state.lastCommand = "STOP";

  await finishCoverageOrContinueHarp(
    projectId,
    robotId,
    runId
  );

  return;
}

        const nextPosition =
          state.coveragePath[state.coverageCurrentIndex];

        if (
          !Array.isArray(nextPosition) ||
          nextPosition.length !== 2
        ) {
          state.coverageCurrentIndex++;
          return;
        }

        const project = await Project.findById(projectId);

        // A stop, restart, or takeover may happen during
        // the database request.
        if (
          state.coverageRunId !== runId ||
          !state.coverageRunning
        ) {
          return;
        }

        if (!project || !Array.isArray(project.grid) ||
            !project.grid.length) {
          if (state.coverageTimer) {
            clearInterval(state.coverageTimer);
            state.coverageTimer = null;
          }

          state.coverageRunning = false;
          state.coveragePaused = true;
          state.lastCommand = "STOP";
          return;
        }

        const row = Number(nextPosition[0]);
        const col = Number(nextPosition[1]);

        if (
          !Number.isInteger(row) ||
          !Number.isInteger(col) ||
          row < 0 ||
          col < 0 ||
          row >= project.grid.length ||
          col >= project.grid[0].length
        ) {
          console.log(
            `${robotId}: Coverage reached map boundary.`
          );

          state.coverageCurrentIndex++;
          return;
        }

        // -----------------------------------------------
        // ADAPTIVE OBSTACLE CHECK
        // -----------------------------------------------

        if (isCoverageCellBlocked(project, row, col)) {
          console.log(
            `${robotId}: Coverage path blocked at [${row}, ${col}]`
          );

          const currentPosition =
            Array.isArray(state.coverageCurrentPosition) &&
            state.coverageCurrentPosition.length === 2
              ? state.coverageCurrentPosition
              : getProjectRobotPosition(project, robotId);

          if (!currentPosition) {
            state.coverageRunning = false;
            state.coveragePaused = true;
            state.lastCommand = "STOP";

            if (state.coverageTimer) {
              clearInterval(state.coverageTimer);
              state.coverageTimer = null;
            }
            return;
          }

          const adaptiveGrid = project.grid.map((gridRow) =>
            gridRow.map((cell) => Number(cell))
          );

          // Preserve the robot's assigned half for normal
          // obstacle replanning. HARP takeover replanning
          // uses the full map in replanHarpTakeover().
          const splitColumn = Math.ceil(
            adaptiveGrid[0].length / 2
          );

          for (let r = 0; r < adaptiveGrid.length; r++) {
            for (let c = 0; c < adaptiveGrid[r].length; c++) {
              const outsideRobotArea =
                robotId === "R1"
                  ? c >= splitColumn
                  : c < splitColumn;

              const isCurrentPosition =
                r === Number(currentPosition[0]) &&
                c === Number(currentPosition[1]);

              if (outsideRobotArea && !isCurrentPosition) {
                adaptiveGrid[r][c] = 1;
              }
            }
          }

          if (Array.isArray(project.obstacles)) {
            for (const obstacle of project.obstacles) {
              if (
                !Array.isArray(obstacle) ||
                obstacle.length !== 2
              ) {
                continue;
              }

              const obstacleRow = Number(obstacle[0]);
              const obstacleCol = Number(obstacle[1]);

              if (
                Number.isInteger(obstacleRow) &&
                Number.isInteger(obstacleCol) &&
                obstacleRow >= 0 &&
                obstacleCol >= 0 &&
                obstacleRow < adaptiveGrid.length &&
                obstacleCol < adaptiveGrid[0].length
              ) {
                adaptiveGrid[obstacleRow][obstacleCol] = 1;
              }
            }
          }

          const adaptiveCoverage =
            generateAdaptiveCoveragePath(
              adaptiveGrid,
              currentPosition,
              state.coverageVisited
            );

          if (
            !adaptiveCoverage ||
            !Array.isArray(adaptiveCoverage.path) ||
            adaptiveCoverage.path.length === 0
          ) {
            state.coverageRunning = false;
            state.coveragePaused = true;
            state.lastCommand = "STOP";

            if (state.coverageTimer) {
              clearInterval(state.coverageTimer);
              state.coverageTimer = null;
            }

            console.log(
              `${robotId}: No safe adaptive coverage path found.`
            );
            return;
          }

          state.coveragePath = adaptiveCoverage.path;
          state.coverageTargets = adaptiveCoverage.targets || [];

          state.coverageTotalCells =
            state.coverageVisited.length +
            state.coverageTargets.length;

          state.coverageCurrentIndex = 0;
          state.coverageCurrentPosition = [
            Number(currentPosition[0]),
            Number(currentPosition[1]),
          ];

          state.coverageRunning = true;
          state.coveragePaused = false;
          state.lastCommand = "COVERAGE";

          console.log(
            `${robotId}: Adaptive coverage path generated.`
          );

          return;
        }

        // -----------------------------------------------
        // UPDATE THIS ROBOT'S POSITION
        // -----------------------------------------------

        saveRobotPosition(project, robotId, [row, col]);

        state.coverageCurrentPosition = [row, col];

        const alreadyVisited = state.coverageVisited.some(
          (cell) =>
            Number(cell[0]) === row &&
            Number(cell[1]) === col
        );

        if (!alreadyVisited) {
          state.coverageVisited.push([row, col]);
        }

        if (state.coverageTotalCells > 0) {
          state.coverageProgress = Math.min(
            100,
            Math.round(
              (state.coverageVisited.length /
                state.coverageTotalCells) *
                100
            )
          );
        }

        state.coverageCurrentIndex++;

        await project.save();

        // The run might have been superseded while saving.
        if (state.coverageRunId !== runId) {
          return;
        }

        console.log(
          `${robotId}: Simulation moved to [${row}, ${col}] | Progress: ${state.coverageProgress}%`
        );

        // -----------------------------------------------
        // FINAL CELL — CHECK FOR TAKEOVER BEFORE STOPPING
        // -----------------------------------------------

        if (
  state.coverageProgress >= 100 ||
  state.coverageCurrentIndex >= state.coveragePath.length
) {
  if (state.coverageTimer) {
    clearInterval(state.coverageTimer);
    state.coverageTimer = null;
  }

  state.coverageRunning = false;
  state.coveragePaused = false;
  state.lastCommand = "STOP";

  await finishCoverageOrContinueHarp(
    projectId,
    robotId,
    runId
  );

  return;
}
      } catch (tickError) {
        console.error(
          `${robotId}: Coverage tick error:`,
          tickError
        );

        if (state.coverageTimer) {
          clearInterval(state.coverageTimer);
          state.coverageTimer = null;
        }

        state.coverageRunning = false;
        state.coveragePaused = true;
        state.lastCommand = "STOP";
      }
    }, 1000);
  } catch (error) {
    console.error(
      `${robotId}: Coverage Simulation Error:`,
      error
    );

    state.coverageRunning = false;
    state.coveragePaused = true;
    state.lastCommand = "STOP";

    if (state.coverageTimer) {
      clearInterval(state.coverageTimer);
      state.coverageTimer = null;
    }
  }
};

// =====================================================
// SEND ADAPTIVE COVERAGE PATH TO REAL ROBOT
// =====================================================

const sendAdaptiveCoveragePathToRobot = async (
  projectId,
  robotId = "R1"
) => {
  const state = getRobotState(robotId);
  const { ip, port } = getRobotConfig(robotId);

  try {
    if (!ip || !state.connected) {
      console.log(
        `${robotId}: Robot not connected. Adaptive path remains in backend state.`
      );

      return {
        sent: false,
        simulation: true,
      };
    }

    const project =
      await Project.findById(projectId);

    if (!project) {
      throw new Error("Project not found.");
    }

    const selectedHeading =
      getProjectRobotHeading(
        project,
        robotId
      );

    console.log(
      `Sending adaptive coverage path to ${robotId}`
    );

    const response = await axios.post(
      `http://${ip}:${port}/coverage`,
      {
        projectId,
        robotId,
        path: state.coveragePath,
        start: state.coverageCurrentPosition,
        heading: selectedHeading,
        totalCells: state.coverageTotalCells,
        action: "resume",
      },
      { timeout: 10000 }
    );

    state.coverageWaitingForReplan = false;
    state.coverageRunning = true;
    state.coveragePaused = false;
    state.lastCommand = "COVERAGE";

    return {
      sent: true,
      simulation: false,
      response: response.data,
    };
  } catch (error) {
    state.coverageWaitingForReplan = true;
    state.coverageRunning = true;
    state.lastCommand = "STOP";

    console.error(
      `Failed to send adaptive coverage path to ${robotId}:`,
      error.message
    );

    throw error;
  }
};
// =====================================================
// SEND COVERAGE PATH
// =====================================================

const sendCoveragePath = async (req, res) => {
  const robotId = getRobotId(req);

  if (!robotId) {
    return res.status(400).json({
      success: false,
      message: "robotId must be R1 or R2.",
    });
  }

  const state = getRobotState(robotId);
  const { ip, port } = getRobotConfig(robotId);

  try {
    const {
      projectId,
      path,
      start,
      action = "start",
    } = req.body;

    console.log("[COVERAGE REQUEST DEBUG]", {
      robotId,
      projectId,
      action,
      pathIsArray: Array.isArray(path),
      pathLength: Array.isArray(path) ? path.length : null,
    });

    if (!projectId) {
      return res.status(400).json({
        success: false,
        message: "Project ID is required.",
      });
    }

    if (!["start", "resume", "restart"].includes(action)) {
      return res.status(400).json({
        success: false,
        message: "Action must be start, resume, or restart.",
      });
    }

    if (!Array.isArray(path) || path.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Coverage path is required.",
      });
    }

    const validPath = path.every(
      (cell) =>
        Array.isArray(cell) &&
        cell.length === 2 &&
        Number.isInteger(Number(cell[0])) &&
        Number.isInteger(Number(cell[1])) &&
        Number(cell[0]) >= 0 &&
        Number(cell[1]) >= 0
    );

    if (!validPath) {
      return res.status(400).json({
        success: false,
        message: "Coverage path contains invalid coordinates.",
      });
    }

    const project = await Project.findById(projectId);

    if (!project) {
      return res.status(404).json({
        success: false,
        message: "Project not found.",
      });
    }

    if (
      action === "resume" &&
      state.coveragePath.length === 0
    ) {
      return res.status(400).json({
        success: false,
        message: "There is no existing coverage path to resume.",
      });
    }

    const existingPosition =
      getProjectRobotPosition(project, robotId);

    const coverageStart =
      Array.isArray(start) && start.length === 2
        ? [Number(start[0]), Number(start[1])]
        : existingPosition || path[0].map(Number);

    const normalisedPath = path.map((cell) => [
      Number(cell[0]),
      Number(cell[1]),
    ]);

    const uniqueCells = (cells) => {
      const seen = new Set();

      return cells.filter((cell) => {
        const key = `${Number(cell[0])},${Number(cell[1])}`;

        if (seen.has(key)) {
          return false;
        }

        seen.add(key);
        return true;
      });
    };

    if (action === "start" || action === "restart") {
  state.coverageVisited = [];
  state.coverageProgress = 0;
  state.coverageTargets = uniqueCells(normalisedPath);
  state.coverageTotalCells = state.coverageTargets.length;

  // The first cell of the coverage path is the mission's
  // original starting position.
  const originalHome = [...normalisedPath[0]];

  if (!project.robotStartPositions) {
    project.robotStartPositions = {};
  }

  project.robotStartPositions[robotId] = originalHome;

  console.log(`[${robotId}] NEW MISSION POSITION DEBUG`);
  console.log("Request start:", coverageStart);
  console.log("Coverage path first cell:", normalisedPath[0]);
  console.log("Saved original home:", originalHome);

  // Reset return-home state for the new mission.
  state.returnHomeActive = false;
  state.returnHomePath = [];
  state.returnHomeCurrentIndex = 0;
  state.returnHomeWaitingForReplan = false;
  state.returnHomeCurrentPosition = [...originalHome];
  state.returnedHome = false;
  state.missionComplete = false;
  state.returnHomeError = null;
  state.completionHandling = false;

} else {
  if (!Array.isArray(state.coverageVisited)) {
    state.coverageVisited = [];
  }

  if (
    !Array.isArray(state.coverageTargets) ||
    state.coverageTargets.length === 0
  ) {
    state.coverageTargets = uniqueCells(normalisedPath);
  }

  if (!state.coverageTotalCells) {
    state.coverageTotalCells = state.coverageTargets.length;
  }
}

    if (state.coverageTimer) {
      clearInterval(state.coverageTimer);
      state.coverageTimer = null;
    }

    state.coverageRunId =
      (state.coverageRunId || 0) + 1;

    state.projectId = projectId;

    state.coveragePath = normalisedPath;
    state.coverageCurrentIndex = 0;
    state.coverageCurrentPosition = coverageStart;
    state.coverageRunning = true;
    state.coveragePaused = false;
    state.coverageWaitingForReplan = false;
    state.lastCommand = "COVERAGE";

    saveRobotPosition(project, robotId, coverageStart);

    await project.save();

    // -----------------------------------------------
    // SIMULATION MODE
    // -----------------------------------------------

    if (!ip || !state.connected) {
      state.mode = "Simulation";
      state.connected = false;

      simulateCoverageMovement(
        projectId,
        robotId,
        state.coverageRunId
      );

      return res.json({
        success: true,
        action,
        message: `Coverage ${action}ed in simulation mode.`,
        robotId,
        mode: "Simulation",
        coverageRunning: true,
        coveragePaused: false,
        coverageProgress: state.coverageProgress,
        coverageVisited: state.coverageVisited,
        coverageTotalCells: state.coverageTotalCells,
      });
    }

    // -----------------------------------------------
    // REAL ESP32
    // -----------------------------------------------

    const selectedHeading =
      project.robotHeadings?.[robotId] ||
      project.robotHeading ||
      "NORTH";

    const response = await axios.post(
      `http://${ip}:${port}/coverage`,
      {
        projectId,
        robotId,
        path: normalisedPath,
        start: coverageStart,
        heading: selectedHeading,
        totalCells: state.coverageTotalCells,
        action,
      },
      { timeout: 10000 }
    );

    state.mode = "Real Robot";
    state.connected = true;

    return res.json({
      success: true,
      action,
      message: "Coverage request accepted by ESP32.",
      robotId,
      mode: "Real Robot",
      coverageRunning: state.coverageRunning,
      coveragePaused: state.coveragePaused,
      coverageProgress: state.coverageProgress,
      coverageVisited: state.coverageVisited,
      coverageTotalCells: state.coverageTotalCells,
      robotResponse: response.data,
    });

  } catch (error) {
    console.error(`${robotId}: Coverage Send Error:`, error.message);

    console.error("[COVERAGE SEND FAILURE]", {
      robotId,
      message: error.message,
      status: error.response?.status,
      response: error.response?.data,
      url: error.config?.url,
      method: error.config?.method,
    });

    state.coverageRunning = false;
    state.coveragePaused = true;
    state.lastCommand = "STOP";

    return res.status(500).json({
      success: false,
      robotId,
      message: "Failed to send coverage path.",
      error: error.message,
    });
  }
};
// =====================================================
// STOP / PAUSE COVERAGE
// =====================================================

const stopCoverage = async (req, res) => {
  const robotId = getRobotId(req);

  if (!robotId) {
    return res.status(400).json({
      success: false,
      message: "robotId must be R1 or R2.",
    });
  }

  const state = getRobotState(robotId);
  const { ip, port } = getRobotConfig(robotId);

  try {
    state.coverageRunId =
      (state.coverageRunId || 0) + 1;

    if (state.coverageTimer) {
      clearInterval(state.coverageTimer);
      state.coverageTimer = null;
    }

    state.coverageRunning = false;
    state.coveragePaused = true;
    state.coverageWaitingForReplan = false;
    state.lastCommand = "STOP";

    if (!ip || !state.connected) {
      return res.json({
        success: true,
        robotId,
        message:
          "Coverage paused in simulation mode.",
        coverageRunning: state.coverageRunning,
        coveragePaused: state.coveragePaused,
        coverageProgress: state.coverageProgress,
        coverageVisited: state.coverageVisited,
        currentPosition:
          state.coverageCurrentPosition,
      });
    }

    await axios.post(
      `http://${ip}:${port}/command`,
      { command: "STOP" },
      { timeout: 10000 }
    );

    return res.json({
      success: true,
      robotId,
      message: "Coverage paused successfully.",
      coverageRunning: state.coverageRunning,
      coveragePaused: state.coveragePaused,
      coverageProgress: state.coverageProgress,
      coverageVisited: state.coverageVisited,
      currentPosition:
        state.coverageCurrentPosition,
    });
  } catch (error) {
    console.error(
      `${robotId}: Coverage Stop Error:`,
      error.message
    );

    state.coverageRunning = false;
    state.coveragePaused = true;
    state.lastCommand = "STOP";

    return res.status(500).json({
      success: false,
      robotId,
      message: "Failed to stop coverage.",
      error: error.message,
    });
  }
};

// =====================================================
// UPDATE COVERAGE PROGRESS
// =====================================================

const updateCoverageProgress = async (req, res) => {
  const robotId = getRobotId(req);

  if (!robotId) {
    return res.status(400).json({
      success: false,
      message: "robotId must be R1 or R2.",
    });
  }

  const state = getRobotState(robotId);

  try {
    const { projectId, position } = req.body;

    if (!projectId) {
      return res.status(400).json({
        success: false,
        message: "Project ID is required.",
      });
    }

    if (
      !Array.isArray(position) ||
      position.length !== 2 ||
      !position.every(
        (value) => Number.isInteger(Number(value))
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Valid robot position is required.",
      });
    }

    const row = Number(position[0]);
    const col = Number(position[1]);

    const project = await Project.findById(projectId);

    if (!project) {
      return res.status(404).json({
        success: false,
        message: "Project not found.",
      });
    }

    if (
      !project.grid?.[row] ||
      col < 0 ||
      col >= project.grid[row].length
    ) {
      return res.status(400).json({
        success: false,
        message: "Robot position is outside the map.",
      });
    }

    saveRobotPosition(
      project,
      robotId,
      [row, col]
    );

    state.coverageCurrentPosition = [row, col];

    if (!Array.isArray(state.coverageVisited)) {
      state.coverageVisited = [];
    }

    const alreadyVisited =
      state.coverageVisited.some(
        (cell) =>
          Number(cell[0]) === row &&
          Number(cell[1]) === col
      );

    if (!alreadyVisited) {
      state.coverageVisited.push([row, col]);
    }

    const totalCells =
      state.coverageTotalCells ||
      state.coveragePath.length;

    if (totalCells > 0) {
      state.coverageProgress = Math.min(
        100,
        Math.round(
          (
            state.coverageVisited.length /
            totalCells
          ) * 100
        )
      );
    }

    if (state.coverageProgress >= 100) {
      state.coverageProgress = 100;
      state.coverageRunning = false;
      state.coveragePaused = false;
      state.lastCommand = "STOP";

      if (state.coverageTimer) {
        clearInterval(state.coverageTimer);
        state.coverageTimer = null;
      }
    }

    await project.save();

    return res.json({
      success: true,
      robotId,
      position: [row, col],
      coverageVisited: state.coverageVisited,
      coverageProgress: state.coverageProgress,
      coverageRunning: state.coverageRunning,
      coveragePaused: state.coveragePaused,
      coverageComplete:
        state.coverageProgress >= 100,
    });
  } catch (error) {
    console.error(
      `${robotId}: Coverage Progress Error:`,
      error
    );

    return res.status(500).json({
      success: false,
      robotId,
      message:
        "Failed to update coverage progress.",
      error: error.message,
    });
  }
};
// =====================================================
// GET COVERAGE STATUS
// =====================================================

const getCoverageStatus = (req, res) => {
  const robotId = getRobotId(req);

  if (!robotId) {
    return res.status(400).json({
      success: false,
      message: "robotId must be R1 or R2.",
    });
  }

  const state = getRobotState(robotId);

  return res.json({
    success: true,
    robotId,
    coverageWaitingForReplan:
      state.coverageWaitingForReplan,
    coverageRunning: state.coverageRunning,
    coveragePaused: state.coveragePaused,
    coverageProgress: state.coverageProgress,
    coveragePath: state.coveragePath,
    coverageVisited: state.coverageVisited,
    coverageTargets: state.coverageTargets,
    coverageTotalCells: state.coverageTotalCells,
    currentPosition: state.coverageCurrentPosition,
    currentIndex: state.coverageCurrentIndex,
    complete: state.coverageProgress >= 100,
  });
};

// =====================================================
// GET ROBOT STATUS
// =====================================================


const getRobotStatus = (req, res) => {
  const robotId = getRobotId(req);

  if (!robotId) {
    return res.status(400).json({
      success: false,
      message: "robotId must be R1 or R2.",
    });
  }

  // Remove internal timer handles before sending state to the frontend.
  const getPublicState = (state) => {
    const {
      coverageTimer,
      returnHomeTimer,
      ...publicState
    } = state;

    return publicState;
  };

  const state = getRobotState(robotId);

  const robots = {
    R1: getPublicState(getRobotState("R1")),
    R2: getPublicState(getRobotState("R2")),
  };

  return res.status(200).json({
    success: true,
    robotId,
    robotStatus: getPublicState(state),
    robots,
  });
};


// =====================================================
// MOVEMENT REPORT
// =====================================================

const reportMovement = async (req, res) => {
  const robotId = getRobotId(req);

  if (!robotId) {
    return res.status(400).json({
      success: false,
      message: "robotId must be R1 or R2.",
    });
  }

  try {
    const {
      projectId,
      movement,
      distance,
      obstacle,
    } = req.body;

    if (!projectId) {
      return res.status(400).json({
        success: false,
        message: "Project ID is required.",
      });
    }

    const validMovements = [
      "FORWARD",
      "BACKWARD",
      "LEFT",
      "RIGHT",
      "STOP",
    ];

    if (!validMovements.includes(movement)) {
      return res.status(400).json({
        success: false,
        message: "Invalid movement.",
      });
    }

    const project = await Project.findById(projectId);

    if (!project) {
      return res.status(404).json({
        success: false,
        message: "Project not found.",
      });
    }

    const position =
      getProjectRobotPosition(project, robotId);

    if (!position) {
      return res.status(400).json({
        success: false,
        message: "Robot position has not been set.",
      });
    }

    let row = Number(position[0]);
    let col = Number(position[1]);

    let heading =
      getProjectRobotHeading(project, robotId);

    const movementDistance =
      Number(distance) > 0 ? Number(distance) : 1;

    // Retain the existing one-grid-cell movement model.
    const steps = 1;

    if (movement === "LEFT") {
      if (heading === "NORTH") heading = "WEST";
      else if (heading === "WEST") heading = "SOUTH";
      else if (heading === "SOUTH") heading = "EAST";
      else if (heading === "EAST") heading = "NORTH";
    }

    if (movement === "RIGHT") {
      if (heading === "NORTH") heading = "EAST";
      else if (heading === "EAST") heading = "SOUTH";
      else if (heading === "SOUTH") heading = "WEST";
      else if (heading === "WEST") heading = "NORTH";
    }

    if (movement === "FORWARD") {
      if (heading === "NORTH") row -= steps;
      else if (heading === "EAST") col += steps;
      else if (heading === "SOUTH") row += steps;
      else if (heading === "WEST") col -= steps;
    }

    if (movement === "BACKWARD") {
      if (heading === "NORTH") row += steps;
      else if (heading === "EAST") col -= steps;
      else if (heading === "SOUTH") row -= steps;
      else if (heading === "WEST") col += steps;
    }

    const grid = project.grid;

    if (
      row < 0 ||
      col < 0 ||
      row >= grid.length ||
      col >= grid[0].length
    ) {
      return res.status(400).json({
        success: false,
        message: "Robot cannot move outside the map.",
        robotPosition: position,
        robotHeading: heading,
      });
    }

    if (Number(grid[row][col]) === 1) {
      return res.status(400).json({
        success: false,
        message: "Robot cannot move into an obstacle.",
        robotPosition: position,
        robotHeading: heading,
      });
    }

    saveRobotPosition(
      project,
      robotId,
      [row, col],
      heading
    );

    await project.save();

    console.log(
      `Robot ${robotId} movement: ${movement} | Position: [${row}, ${col}] | Heading: ${heading} | Distance: ${movementDistance} | Obstacle: ${obstacle}`
    );

    return res.json({
      success: true,
      robotId,
      message:
        "Robot movement recorded successfully.",
      movement,
      distance: movementDistance,
      obstacle: obstacle || false,
      robotPosition: [row, col],
      robotHeading: heading,
    });
  } catch (error) {
    console.error(
      `${robotId}: Report Movement Error:`,
      error
    );

    return res.status(500).json({
      success: false,
      robotId,
      message:
        "Failed to update robot movement.",
      error: error.message,
    });
  }
};

// =====================================================
// UPDATE ROBOT POSITION
// =====================================================

const updateRobotPosition = async (req, res) => {
  const robotId = getRobotId(req);

  if (!robotId) {
    return res.status(400).json({
      success: false,
      message: "robotId must be R1 or R2.",
    });
  }

  const state = getRobotState(robotId);

  try {
    const {
      projectId,
      robotPosition,
      robotHeading,
    } = req.body;

    if (!projectId) {
      return res.status(400).json({
        success: false,
        message: "Project ID is required.",
      });
    }

    if (
      !Array.isArray(robotPosition) ||
      robotPosition.length !== 2
    ) {
      return res.status(400).json({
        success: false,
        message: "Valid robot position is required.",
      });
    }

    const row = Number(robotPosition[0]);
    const col = Number(robotPosition[1]);

    if (
      !Number.isInteger(row) ||
      !Number.isInteger(col)
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Robot position must contain valid grid coordinates.",
      });
    }

    const validHeadings = [
      "NORTH",
      "EAST",
      "SOUTH",
      "WEST",
    ];

    const heading = validHeadings.includes(robotHeading)
      ? robotHeading
      : "NORTH";

    const project = await Project.findById(projectId);

    if (!project) {
      return res.status(404).json({
        success: false,
        message: "Project not found.",
      });
    }

    const grid = project.grid;

    if (
      !Array.isArray(grid) ||
      grid.length === 0 ||
      !Array.isArray(grid[0])
    ) {
      return res.status(400).json({
        success: false,
        message: "Project grid is invalid.",
      });
    }

    if (
      row < 0 ||
      col < 0 ||
      row >= grid.length ||
      col >= grid[0].length
    ) {
      return res.status(400).json({
        success: false,
        message: "Robot position is outside the map.",
      });
    }

    if (Number(grid[row][col]) === 1) {
      return res.status(400).json({
        success: false,
        message:
          "Robot cannot be placed on an obstacle.",
      });
    }

    saveRobotPosition(
      project,
      robotId,
      [row, col],
      heading
    );

    // Keep coverage and return-home positions separate.
if (state.returnHomeActive) {
  state.returnHomeCurrentPosition = [row, col];
} else {
  state.coverageCurrentPosition = [row, col];
}

    if (state.coverageRunning) {
      if (!Array.isArray(state.coverageVisited)) {
        state.coverageVisited = [];
      }

      const alreadyVisited =
        state.coverageVisited.some(
          (cell) =>
            Array.isArray(cell) &&
            Number(cell[0]) === row &&
            Number(cell[1]) === col
        );

      if (!alreadyVisited) {
        state.coverageVisited.push([row, col]);
      }

      if (state.coverageTotalCells > 0) {
        state.coverageProgress = Math.min(
          100,
          Math.round(
            (
              state.coverageVisited.length /
              state.coverageTotalCells
            ) * 100
          )
        );
      }
    }

    await project.save();

    return res.json({
      success: true,
      robotId,
      message:
        "Robot position updated successfully.",
      robotPosition: [row, col],
      robotHeading: heading,
      coverageProgress: state.coverageProgress,
      coverageVisited: state.coverageVisited,
    });
  } catch (error) {
    console.error(
      `${robotId}: Update Robot Position Error:`,
      error
    );

    return res.status(500).json({
      success: false,
      robotId,
      message: "Failed to update robot position.",
      error: error.message,
    });
  }
};

// =====================================================
// RESET COVERAGE
// =====================================================

const resetCoverage = async (req, res) => {
  const robotId = getRobotId(req);

  if (!robotId) {
    return res.status(400).json({
      success: false,
      message: "robotId must be R1 or R2.",
    });
  }

  const state = getRobotState(robotId);
  const { ip, port } = getRobotConfig(robotId);

  try {
    // Reset only the selected robot's coverage state.
    state.coverageRunId =
      (state.coverageRunId || 0) + 1;

    if (state.coverageTimer) {
      clearInterval(state.coverageTimer);
      state.coverageTimer = null;
    }

    state.coverageRunning = false;
    state.coveragePaused = false;
    state.coverageWaitingForReplan = false;
    state.coverageProgress = 0;
    state.coveragePath = [];
    state.coverageVisited = [];
    state.coverageTargets = [];
    state.coverageCurrentPosition = null;
    state.coverageCurrentIndex = 0;
    state.coverageTotalCells = 0;
    state.lastCommand = "STOP";

    // Stop only this robot's ESP32, if connected.
    if (ip && state.connected) {
      await axios.post(
        `http://${ip}:${port}/command`,
        { command: "STOP" },
        { timeout: 5000 }
      );
    }

    return res.json({
      success: true,
      robotId,
      message:
        `${robotId} coverage reset successfully.`,
    });
  } catch (error) {
    console.error(
      `${robotId}: Reset Coverage Error:`,
      error.message
    );

    return res.status(500).json({
      success: false,
      robotId,
      message:
        "Coverage state was reset, but stopping the robot failed.",
      error: error.message,
    });
  }
};



const handleHarpFailure = async (
  failedRobotId,
  reason = "Robot failure"
) => {
  if (!["R1", "R2"].includes(failedRobotId)) {
    throw new Error("Invalid robotId");
  }

  const failedRobot = getRobotState(failedRobotId);
  const survivorId = failedRobotId === "R1" ? "R2" : "R1";
  const survivor = getRobotState(survivorId);

  // Invalidate and stop the failed robot's current run.
  failedRobot.coverageRunId =
    (failedRobot.coverageRunId || 0) + 1;

  if (failedRobot.coverageTimer) {
    clearInterval(failedRobot.coverageTimer);
    failedRobot.coverageTimer = null;
  }

  failedRobot.coverageRunning = false;
  failedRobot.coveragePaused = true;
  failedRobot.coverageWaitingForReplan = false;
  failedRobot.lastCommand = "STOP";

  // Attempt to stop the physical failed robot.
  const config = getRobotConfig(failedRobotId);

  if (config.ip && failedRobot.connected) {
    try {
      await axios.post(
        `http://${config.ip}:${config.port}/command`,
        { command: "STOP" },
        { timeout: 2000 }
      );

      console.log(`[HARP] STOP sent to ${failedRobotId}.`);
    } catch (error) {
      console.warn(
        `[HARP] Could not send STOP to ${failedRobotId}:`,
        error.message
      );
    }
  }

  const cellKey = (cell) => {
    if (!Array.isArray(cell) || cell.length !== 2) {
      return null;
    }

    const row = Number(cell[0]);
    const col = Number(cell[1]);

    if (!Number.isInteger(row) || !Number.isInteger(col)) {
      return null;
    }

    return `${row},${col}`;
  };

  const failedVisitedKeys = new Set(
    (failedRobot.coverageVisited || [])
      .map(cellKey)
      .filter(Boolean)
  );

  const survivorVisitedKeys = new Set(
    (survivor.coverageVisited || [])
      .map(cellKey)
      .filter(Boolean)
  );

  // Use assigned targets first. Fall back to the path if needed.
  const plannedCells =
    Array.isArray(failedRobot.coverageTargets) &&
    failedRobot.coverageTargets.length > 0
      ? failedRobot.coverageTargets
      : failedRobot.coveragePath || [];

  const existingQueue = Array.isArray(
    survivor.harpTakeoverTargets
  )
    ? survivor.harpTakeoverTargets
    : [];

  const queuedKeys = new Set(
    existingQueue.map(cellKey).filter(Boolean)
  );

  const remainingTargets = [];

  for (const cell of plannedCells) {
    const key = cellKey(cell);

    if (
      !key ||
      failedVisitedKeys.has(key) ||
      survivorVisitedKeys.has(key) ||
      queuedKeys.has(key)
    ) {
      continue;
    }

    queuedKeys.add(key);

    remainingTargets.push([
      Number(cell[0]),
      Number(cell[1]),
    ]);
  }

  survivor.harpTakeoverTargets = [
    ...existingQueue,
    ...remainingTargets,
  ];

  console.log(
    `[HARP] ${failedRobotId} failed: ${reason}. ` +
    `${remainingTargets.length} new cells queued for ${survivorId}.`
  );

  // Start takeover immediately only when the survivor is idle.
  // An active coverage run is not interrupted.
  let takeoverStarted = false;
  let takeoverError = null;

  const projectId =
    survivor.projectId || failedRobot.projectId;

  if (
    survivor.harpTakeoverTargets.length > 0 &&
    !survivor.coverageRunning &&
    projectId
  ) {
    try {
      takeoverStarted = await replanHarpTakeover(
        projectId,
        survivorId
      );
    } catch (error) {
      takeoverError = error.message;

      console.error(
        `[HARP] Could not start takeover for ${survivorId}:`,
        error.message
      );
    }
  } else if (
    survivor.harpTakeoverTargets.length > 0 &&
    !projectId
  ) {
    console.warn(
      `[HARP] Takeover remains queued: no active project ID is available for ${survivorId}.`
    );
  }

  return {
    failedRobotId,
    survivorId,
    remainingCells: remainingTargets.length,
    queuedCells: survivor.harpTakeoverTargets.length,
    takeoverStarted,
    reason,
    ...(takeoverError ? { takeoverError } : {}),
  };
};






const replanHarpTakeover = async (projectId, robotId) => {
  if (!["R1", "R2"].includes(robotId)) {
    return false;
  }

  const state = getRobotState(robotId);
  const { ip, port } = getRobotConfig(robotId);
  const failedRobotId = robotId === "R1" ? "R2" : "R1";
  const failedRobot = getRobotState(failedRobotId);

  if (
    !Array.isArray(state.harpTakeoverTargets) ||
    state.harpTakeoverTargets.length === 0
  ) {
    return false;
  }

  let project;

  try {
    project = await Project.findById(projectId);

    if (
      !project ||
      !Array.isArray(project.grid) ||
      project.grid.length === 0
    ) {
      console.error(
        `[HARP] Cannot plan takeover for ${robotId}: project or grid unavailable.`
      );
      return false;
    }

    const currentPosition =
      Array.isArray(state.coverageCurrentPosition) &&
      state.coverageCurrentPosition.length === 2
        ? state.coverageCurrentPosition.map(Number)
        : getProjectRobotPosition(project, robotId);

    if (
      !currentPosition ||
      currentPosition.length !== 2 ||
      !currentPosition.every(Number.isInteger)
    ) {
      console.error(
        `[HARP] Cannot plan takeover for ${robotId}: current position unavailable.`
      );
      return false;
    }

    // Stop any previous simulation run before replacing its path.
    

    const combinedVisited = [];
    const visitedKeys = new Set();

    const addVisited = (cells) => {
      if (!Array.isArray(cells)) return;

      for (const cell of cells) {
        if (
          !Array.isArray(cell) ||
          cell.length !== 2
        ) {
          continue;
        }

        const row = Number(cell[0]);
        const col = Number(cell[1]);

        if (
          !Number.isInteger(row) ||
          !Number.isInteger(col)
        ) {
          continue;
        }

        const key = `${row},${col}`;

        if (!visitedKeys.has(key)) {
          visitedKeys.add(key);
          combinedVisited.push([row, col]);
        }
      }
    };

    addVisited(state.coverageVisited);
    addVisited(failedRobot.coverageVisited);

    // Include cells the failed robot still needed to cover.
    const takeoverTargets = state.harpTakeoverTargets;

    const grid = project.grid.map((row) =>
      row.map((cell) => Number(cell))
    );

    const plan = generateAdaptiveCoveragePath(
      grid,
      currentPosition,
      combinedVisited
    );

    if (
  !plan ||
  !Array.isArray(plan.path) ||
  plan.path.length === 0
) {
  // Keep queued work so a later retry can attempt it again.
  state.harpTakeoverTargets = Array.isArray(
    state.harpTakeoverTargets
  )
    ? state.harpTakeoverTargets
    : [];

  state.coverageRunning = false;
  state.coveragePaused = true;
  state.coverageWaitingForReplan = false;
  state.lastCommand = "STOP";

  console.error(
    `[HARP] No takeover path could be generated for ${robotId}. ` +
    `${state.harpTakeoverTargets.length} targets remain queued.`
  );

  return false;
}

    // Keep only valid, not-yet-visited targets.
    const remainingTargets = [];
    const targetKeys = new Set();

    for (const cell of [
      ...takeoverTargets,
      ...(Array.isArray(plan.targets) ? plan.targets : []),
    ]) {
      if (!Array.isArray(cell) || cell.length !== 2) {
        continue;
      }

      const row = Number(cell[0]);
      const col = Number(cell[1]);

      if (
        !Number.isInteger(row) ||
        !Number.isInteger(col) ||
        row < 0 ||
        col < 0 ||
        row >= grid.length ||
        col >= grid[0].length
      ) {
        continue;
      }

      const key = `${row},${col}`;

      if (
        visitedKeys.has(key) ||
        targetKeys.has(key) ||
        Number(grid[row][col]) !== 0
      ) {
        continue;
      }

      targetKeys.add(key);
      remainingTargets.push([row, col]);
    }

    if (remainingTargets.length === 0) {
  // Include the survivor's current cell in the coverage history.
  const completedKeys = new Set(visitedKeys);

  completedKeys.add(
    `${currentPosition[0]},${currentPosition[1]}`
  );

  // Identify free grid cells not yet recorded as covered.
  const uncoveredCells = [];

  for (let row = 0; row < grid.length; row++) {
    for (let col = 0; col < grid[row].length; col++) {
      if (
        Number(grid[row][col]) !== 0 ||
        completedKeys.has(`${row},${col}`)
      ) {
        continue;
      }

      uncoveredCells.push([row, col]);
    }
  }

  if (uncoveredCells.length > 0) {
    // Retain the work instead of falsely reporting completion.
    state.harpTakeoverTargets = uncoveredCells;
    state.coverageRunning = false;
    state.coveragePaused = true;
    state.lastCommand = "STOP";

    console.warn(
      `[HARP] ${robotId} has ${uncoveredCells.length} ` +
      "uncovered free cells. Takeover is not complete."
    );

    return false;
  }

  state.harpTakeoverTargets = [];
  state.coverageVisited = combinedVisited;
  state.coverageRunning = false;
  state.coveragePaused = false;
  state.coverageProgress = 100;
  state.lastCommand = "STOP";

  console.log(
    `[HARP] ${robotId} has no uncovered free grid cells.`
  );

  return true;
}

    
    // Preserve the complete planner-generated route.
    // Removing intermediate cells can create non-adjacent moves
    // that the ESP32 rejects.
    const takeoverPath = plan.path.map((cell) => [
      Number(cell[0]),
      Number(cell[1]),
    ]);

    const isValidCell = ([row, col]) =>
      Number.isInteger(row) &&
      Number.isInteger(col) &&
      row >= 0 &&
      col >= 0 &&
      row < grid.length &&
      col < grid[row].length &&
      Number(grid[row][col]) === 0;

    // The route must begin at the survivor's actual current position.
    if (
      takeoverPath.length === 0 ||
      takeoverPath[0][0] !== currentPosition[0] ||
      takeoverPath[0][1] !== currentPosition[1]
    ) {
      console.error(
        `[HARP] Generated route does not begin at ${robotId}'s current position.`
      );
      return false;
    }

    // Validate every cell and ensure each movement is to an
    // adjacent grid cell. Keep the route unchanged if valid.
    let validRoute = true;

    for (let i = 0; i < takeoverPath.length; i++) {
      const cell = takeoverPath[i];

      if (!isValidCell(cell)) {
        validRoute = false;
        break;
      }

      if (i > 0) {
        const previous = takeoverPath[i - 1];
        const distance =
          Math.abs(cell[0] - previous[0]) +
          Math.abs(cell[1] - previous[1]);

        if (distance !== 1) {
          validRoute = false;
          break;
        }
      }
    }

    if (!validRoute) {
      console.error(
        `[HARP] Generated takeover route is invalid or non-adjacent for ${robotId}.`
      );
      return false;
    }

    // Confirm that the route actually visits every remaining target.
    // Every takeover target must be present in the route.
const routeKeys = new Set(
  takeoverPath.map(([row, col]) => `${row},${col}`)
);

const missingTargets = remainingTargets.filter(
  ([row, col]) => !routeKeys.has(`${row},${col}`)
);

if (missingTargets.length > 0) {
  console.error(
    `[HARP] Cannot start takeover for ${robotId}: ` +
    `${missingTargets.length} targets are missing from the route.`
  );

  console.error(
    "[HARP] Missing targets:",
    JSON.stringify(missingTargets)
  );

  // Preserve the queue so the takeover can be retried.
  state.harpTakeoverTargets = [
    ...new Map(
      [
        ...state.harpTakeoverTargets,
        ...missingTargets,
      ].map(([row, col]) => [
        `${row},${col}`,
        [row, col],
      ])
    ).values(),
  ];

  return false;
}

    const filteredPath = takeoverPath;

    // Only replace the current run after the takeover route
// has passed all validation checks.
if (state.coverageTimer) {
  clearInterval(state.coverageTimer);
  state.coverageTimer = null;
}

state.coverageRunId = (state.coverageRunId || 0) + 1;
const runId = state.coverageRunId;

    state.coveragePath = filteredPath;
    state.coverageCurrentIndex = 0;
    state.coverageCurrentPosition = currentPosition.map(Number);
    state.coverageVisited = combinedVisited;
    state.coverageTargets = remainingTargets;
    state.coverageTotalCells =
      combinedVisited.length + remainingTargets.length;
    state.coverageProgress =
      state.coverageTotalCells > 0
        ? Math.min(
            100,
            Math.round(
              (combinedVisited.length / state.coverageTotalCells) * 100
            )
          )
        : 0;
    state.coverageRunning = true;
    state.coveragePaused = false;
    state.coverageWaitingForReplan = false;
    state.lastCommand = "COVERAGE";

    saveRobotPosition(project, robotId, currentPosition);
    await project.save();

    // REAL ROBOT: send the takeover path directly to the surviving ESP32.
    if (ip && state.connected) {
      const selectedHeading =
        project.robotHeadings?.[robotId] ||
        project.robotHeading ||
        "NORTH";

      try {
        const response = await axios.post(
          `http://${ip}:${port}/coverage`,
          {
            projectId,
            robotId,
            path: filteredPath,
            start: currentPosition,
            heading: selectedHeading,
            totalCells: state.coverageTotalCells,
            action: "restart",
          },
          { timeout: 10000 }
        );

        // Don't overwrite a newer run that started during the request.
        if (state.coverageRunId !== runId) {
          return false;
        }

        state.mode = "Real Robot";
        state.connected = true;
        state.harpTakeoverTargets = [];

        console.log(
          `[HARP] ${robotId} accepted physical takeover path: ` +
          `${remainingTargets.length} remaining cells.`
        );

        console.log("[HARP] ESP32 response:", response.data);

        return true;
      } catch (error) {
        if (state.coverageRunId === runId) {
          state.coverageRunning = false;
          state.coveragePaused = true;
          state.lastCommand = "STOP";
        }

        console.error(
          `[HARP] Failed to send takeover path to ${robotId}:`,
          error.message
        );

        return false;
      }
    }

    // SIMULATION: preserve the existing simulation workflow.
    state.mode = "Simulation";
    state.connected = false;
    state.harpTakeoverTargets = [];

    simulateCoverageMovement(projectId, robotId, runId);

    console.log(
      `[HARP] ${robotId} started simulated takeover: ` +
      `${remainingTargets.length} remaining cells.`
    );

    return true;
  } catch (error) {
    console.error(
      `[HARP] Takeover planning failed for ${robotId}:`,
      error.message
    );

    state.coverageRunning = false;
    state.coveragePaused = true;
    state.lastCommand = "STOP";

    return false;
  }
};

const finishCoverageOrContinueHarp = async (
  projectId,
  robotId,
  runId
) => {
  const state = getRobotState(robotId);

  await replanHarpTakeover(projectId, robotId);

  // A newer coverage run may have started.
  if (state.coverageRunId !== runId) {
    return;
  }

  // HARP takeover route is running.
  if (state.coverageRunning) {
    console.log(
      `[${robotId}] HARP takeover is continuing.`
    );
    return;
  }

  // Takeover targets are still pending.
  if (
    Array.isArray(state.harpTakeoverTargets) &&
    state.harpTakeoverTargets.length > 0
  ) {
    state.coverageRunning = false;
    state.coveragePaused = true;
    state.lastCommand = "STOP";

    console.warn(
      `[${robotId}] Takeover work remains. Return-home postponed.`
    );
    return;
  }

  // All coverage and takeover work is complete.
  state.coverageRunning = false;
  state.coveragePaused = false;
  state.coverageProgress = 100;
  state.lastCommand = "STOP";

  console.log(
    `[${robotId}] All coverage and takeover work completed.`
  );

  const returnStarted = await startReturnHome(
    projectId,
    robotId
  );

  if (!returnStarted?.success) {
    console.error(
      `[${robotId}] Could not start return-home:`,
      returnStarted?.message
    );
  }
};

// =====================================================
// PHYSICAL ROBOT COVERAGE COMPLETION
// =====================================================

const reportCoverageCompleted = async (req, res) => {
  const robotId = getRobotId(req);

  if (!robotId) {
    return res.status(400).json({
      success: false,
      message: "robotId must be R1 or R2.",
    });
  }

  const { projectId } = req.body;

  if (!projectId) {
    return res.status(400).json({
      success: false,
      message: "projectId is required.",
    });
  }

  const state = getRobotState(robotId);

  try {
    if (
      state.returnHomeActive ||
      state.returnHomeWaitingForReplan
    ) {
      return res.json({
        success: true,
        message: `${robotId} is already returning home.`,
      });
    }

    // Ask the ESP32 to retry if another completion operation
    // is currently running.
    if (state.completionHandling) {
      return res.status(503).json({
        success: false,
        message: "Completion is still being processed. Retry shortly.",
      });
    }

    state.completionHandling = true;
    state.coverageRunning = false;
    state.coveragePaused = false;
    state.lastCommand = "STOP";

    const runId = state.coverageRunId;

    await finishCoverageOrContinueHarp(
      projectId,
      robotId,
      runId
    );

    // HARP takeover is running successfully.
    if (state.coverageRunning) {
      return res.json({
        success: true,
        robotId,
        message: "HARP takeover is continuing.",
        coverageRunning: true,
      });
    }

    // Return-home has successfully started.
    if (state.returnHomeActive) {
      return res.json({
        success: true,
        robotId,
        message: "Coverage completed. Return-home started.",
        returnHomeActive: true,
      });
    }

    // Neither takeover nor return-home started.
    // Return a failure so the ESP32 retries.
    return res.status(503).json({
      success: false,
      robotId,
      message:
        state.returnHomeError ||
        "Takeover or return-home could not start. Retrying is required.",
    });

  } catch (error) {
    console.error(
      `[${robotId}] Coverage completion error:`,
      error
    );

    return res.status(500).json({
      success: false,
      message: "Failed to process coverage completion.",
      error: error.message,
    });

  } finally {
    state.completionHandling = false;
  }
};


// =====================================================
// PHYSICAL ROBOT RETURN-HOME COMPLETION
// =====================================================

const reportReturnHomeCompleted = async (req, res) => {
  const robotId = getRobotId(req);

  if (!robotId) {
    return res.status(400).json({
      success: false,
      message: "robotId must be R1 or R2.",
    });
  }

  const { projectId, robotPosition } = req.body;

  if (!projectId || !Array.isArray(robotPosition) ||
      robotPosition.length !== 2) {
    return res.status(400).json({
      success: false,
      message: "projectId and robotPosition [row, col] are required.",
    });
  }

  const state = getRobotState(robotId);

  try {
    const project = await Project.findById(projectId);

    if (!project) {
      return res.status(404).json({
        success: false,
        message: "Project not found.",
      });
    }

    const home = project.robotStartPositions?.[robotId];

    if (!Array.isArray(home) || home.length !== 2) {
      return res.status(400).json({
        success: false,
        message: `Home position for ${robotId} has not been saved.`,
      });
    }

    const row = Number(robotPosition[0]);
    const col = Number(robotPosition[1]);

    if (
      !Number.isInteger(row) ||
      !Number.isInteger(col) ||
      row !== home[0] ||
      col !== home[1]
    ) {
      return res.status(400).json({
        success: false,
        message: "Reported position does not match the saved home position.",
        expectedHome: home,
        reportedPosition: [row, col],
      });
    }

    // Save the confirmed home position.
    const heading = getProjectRobotHeading(project, robotId);

    saveRobotPosition(
      project,
      robotId,
      [row, col],
      heading
    );

    await project.save();

    // Mark this robot's mission as complete.
    state.returnHomeActive = false;
    state.returnHomeWaitingForReplan = false;
    state.returnHomeCurrentPosition = [row, col];
    state.returnHomeCurrentIndex = state.returnHomePath.length;
    state.returnedHome = true;
    state.missionComplete = true;
    state.lastCommand = "STOP";
    state.coverageRunning = false;
    state.coveragePaused = false;
    state.returnHomeError = null;

    if (state.returnHomeTimer) {
      clearTimeout(state.returnHomeTimer);
      state.returnHomeTimer = null;
    }

    return res.json({
      success: true,
      robotId,
      message: `${robotId} has reached its home position. Mission completed.`,
      homePosition: [row, col],
      missionComplete: true,
    });
  } catch (error) {
    console.error(
      `[${robotId}] Return-home completion error:`,
      error
    );

    return res.status(500).json({
      success: false,
      message: "Failed to confirm return-home completion.",
      error: error.message,
    });
  }
};

// =====================================================
// EXPORT
// =====================================================

module.exports = {
  connectRobot,
  sendCommand,
  sendCoveragePath,
  sendAdaptiveCoveragePathToRobot,
  stopCoverage,
  getRobotStatus,
  reportMovement,
  updateRobotPosition,
  updateCoverageProgress,
  resetCoverage,
  getCoverageStatus,
   handleHarpFailure,
   startReturnHome,
   reportCoverageCompleted,
reportReturnHomeCompleted,
   replanHarpTakeover
};

