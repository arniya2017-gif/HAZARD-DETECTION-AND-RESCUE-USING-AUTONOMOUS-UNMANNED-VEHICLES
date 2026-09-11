const axios = require("axios");
const Project = require("../models/Project");

// ================================
// Current robot status
// ================================

const robotStatus = require("../utils/robotState");

// ================================
// Coverage path generation
// ================================

const {
  generateAdaptiveCoveragePath,
} = require("../utils/coverage");

// ================================
// Connect Robot
// ================================

const connectRobot = async (req, res) => {
  try {
    const robotIP = process.env.ESP32_IP;
    const robotPort = process.env.ESP32_PORT || 80;

    // ==============================
    // Simulation Mode
    // ==============================

    if (!robotIP) {
      robotStatus.connected = false;
      robotStatus.mode = "Simulation";

      return res.status(200).json({
        success: true,
        simulation: true,
        message:
          "ESP32 not configured. Running in Simulation Mode.",
        robotStatus,
      });
    }

    // ==============================
    // Ping ESP32
    // ==============================

    await axios.get(
      `http://${robotIP}:${robotPort}/status`,
      {
        timeout: 10000,
      }
    );

    robotStatus.connected = true;
    robotStatus.mode = "Real Robot";

    return res.status(200).json({
      success: true,
      simulation: false,
      message:
        "Connected to ESP32 successfully.",
      robotStatus,
    });

  } catch (err) {

    robotStatus.connected = false;
    robotStatus.mode = "Simulation";

    return res.status(200).json({
      success: true,
      simulation: true,
      message:
        "ESP32 unreachable. Falling back to Simulation Mode.",
      robotStatus,
    });
  }
};

// ================================
// Send Single Movement Command
// ================================

const sendCommand = async (req, res) => {

  try {

    const { command } = req.body;

    if (!command) {

      return res.status(400).json({
        success: false,
        message: "Command is required.",
      });

    }

    robotStatus.lastCommand = command;

    // ==============================
    // TERMINAL LOG
    // ==============================

    console.log(
      "\n========================================"
    );

    console.log(
      "🤖 Robot Command Received"
    );

    console.log(
      "Command :",
      command
    );

    console.log(
      "Mode    :",
      robotStatus.mode
    );

    console.log(
      "Time    :",
      new Date().toLocaleTimeString()
    );

    console.log(
      "========================================\n"
    );

    const robotIP = process.env.ESP32_IP;
    const robotPort =
      process.env.ESP32_PORT || 80;

    // ==============================
    // Simulation Mode
    // ==============================

    if (!robotIP) {

      console.log(
        "Running in Simulation Mode...\n"
      );

      return res.status(200).json({

        success: true,

        simulation: true,

        message:
          `Simulation: ${command} executed.`,

        robotStatus,

      });

    }

    // ==============================
    // Real Robot Mode
    // ==============================

    console.log(
      `Sending command to ESP32 (${robotIP})...`
    );

    await axios.post(

      `http://${robotIP}:${robotPort}/command`,

      {
        command,
      },

      {
        timeout: 10000,
      }

    );

    console.log(
      "Command sent successfully.\n"
    );

    return res.status(200).json({

      success: true,

      simulation: false,

      message:
        `Robot executed ${command}.`,

      robotStatus,

    });

  } catch (err) {

    console.log(
      "Robot Communication Error:"
    );

    console.log(
      err.message
    );

    return res.status(500).json({

      success: false,

      message:
        "Failed to send command.",

    });

  }

};

// =====================================================
// CHECK WHETHER A CELL IS AN OBSTACLE
// =====================================================
//
// We check BOTH:
//
// 1. project.grid
// 2. project.obstacles
//
// This prevents an old obstacle from being ignored if
// the obstacle list and grid ever become temporarily
// out of sync.
// =====================================================

const isCoverageCellBlocked = (
  project,
  row,
  col
) => {

  // -----------------------------------------------
  // Grid check
  // -----------------------------------------------

  if (
    project.grid &&
    project.grid[row] &&
    Number(project.grid[row][col]) === 1
  ) {

    return true;

  }

  // -----------------------------------------------
  // Obstacles array check
  // -----------------------------------------------

  if (
    Array.isArray(project.obstacles)
  ) {

    const obstacleExists =
      project.obstacles.some(
        (obstacle) =>
          Array.isArray(obstacle) &&
          obstacle.length === 2 &&
          Number(obstacle[0]) === row &&
          Number(obstacle[1]) === col
      );

    if (obstacleExists) {

      return true;

    }

  }

  return false;

};

// =====================================================
// SIMULATE COVERAGE MOVEMENT
// =====================================================

const simulateCoverageMovement = async (
  projectId
) => {

  try {

    // ==============================================
    // PREVENT DUPLICATE SIMULATION TIMERS
    // ==============================================

    if (robotStatus.coverageTimer) {

      clearInterval(
        robotStatus.coverageTimer
      );

    }

    robotStatus.coverageTimer =
      setInterval(async () => {

        // ============================================
        // STOP IF COVERAGE IS NO LONGER RUNNING
        // ============================================

        if (
          !robotStatus.coverageRunning
        ) {

          clearInterval(
            robotStatus.coverageTimer
          );

          robotStatus.coverageTimer =
            null;

          return;

        }

        // ============================================
        // CHECK WHETHER PATH IS FINISHED
        // ============================================

        if (
          robotStatus.coverageCurrentIndex >=
          robotStatus.coveragePath.length
        ) {

          clearInterval(
            robotStatus.coverageTimer
          );

          robotStatus.coverageTimer =
            null;

          robotStatus.coverageProgress =
            100;

          robotStatus.coverageRunning =
            false;

          robotStatus.coveragePaused =
            false;

          robotStatus.lastCommand =
            "STOP";

          console.log(
            "✅ Simulated coverage completed."
          );

          return;

        }

        // ============================================
        // GET NEXT POSITION
        // ============================================

        const nextPosition =
          robotStatus.coveragePath[
            robotStatus.coverageCurrentIndex
          ];

        if (
          !Array.isArray(nextPosition) ||
          nextPosition.length !== 2
        ) {

          robotStatus.coverageCurrentIndex++;

          return;

        }

        // ============================================
        // FIND PROJECT
        // ============================================

        const project =
          await Project.findById(
            projectId
          );

        if (!project) {

          clearInterval(
            robotStatus.coverageTimer
          );

          robotStatus.coverageTimer =
            null;

          robotStatus.coverageRunning =
            false;

          return;

        }

        // ============================================
        // CHECK NEXT CELL BOUNDS
        // ============================================

        const row =
          Number(nextPosition[0]);

        const col =
          Number(nextPosition[1]);

        if (
          !Number.isInteger(row) ||
          !Number.isInteger(col) ||
          row < 0 ||
          col < 0 ||
          row >= project.grid.length ||
          col >= project.grid[0].length
        ) {

          console.log(
            "⚠️ Coverage reached map boundary."
          );

          robotStatus.coverageCurrentIndex++;

          return;

        }

        // ============================================
        // AUTHORITATIVE OBSTACLE CHECK
        // ============================================

        if (
          isCoverageCellBlocked(
            project,
            row,
            col
          )
        ) {

          console.log(
            `🛑 Coverage path blocked at [${row}, ${col}]`
          );

          console.log(
            "🔄 Generating a new adaptive path..."
          );

          // ==========================================
          // CURRENT ROBOT POSITION
          // ==========================================

          const currentPosition =
            Array.isArray(
              robotStatus.coverageCurrentPosition
            ) &&
            robotStatus.coverageCurrentPosition.length === 2
              ? robotStatus.coverageCurrentPosition
              : project.robotPosition;

          // ==========================================
// GENERATE NEW PATH
// ==========================================
//
// The obstacle may exist in project.obstacles even
// when project.grid has not been updated yet.
//
// Therefore we create a temporary adaptive grid that
// combines BOTH sources:
//
// 1. project.grid
// 2. project.obstacles
//
// This ensures the adaptive path generator sees every
// known obstacle as blocked.
//

const adaptiveGrid =
  project.grid.map(
    (gridRow) =>
      gridRow.map(
        (cell) =>
          Number(cell)
      )
  );

// ==========================================
// ADD ALL STORED OBSTACLES TO ADAPTIVE GRID
// ==========================================

if (
  Array.isArray(project.obstacles)
) {

  for (
    const obstacle of project.obstacles
  ) {

    if (
      !Array.isArray(obstacle) ||
      obstacle.length !== 2
    ) {

      continue;

    }

    const obstacleRow =
      Number(obstacle[0]);

    const obstacleCol =
      Number(obstacle[1]);

    // ------------------------------------------
    // Make sure obstacle is inside the grid
    // ------------------------------------------

    if (
      Number.isInteger(obstacleRow) &&
      Number.isInteger(obstacleCol) &&
      obstacleRow >= 0 &&
      obstacleCol >= 0 &&
      obstacleRow < adaptiveGrid.length &&
      obstacleCol < adaptiveGrid[0].length
    ) {

      adaptiveGrid[
        obstacleRow
      ][
        obstacleCol
      ] = 1;

    }

  }

}

// ==========================================
// GENERATE ADAPTIVE PATH
// ==========================================

const adaptiveCoverage =
  generateAdaptiveCoveragePath(
    adaptiveGrid,
    currentPosition,
    robotStatus.coverageVisited
  );

          // ==========================================
          // CHECK WHETHER NEW PATH EXISTS
          // ==========================================

          if (
            !adaptiveCoverage.path ||
            adaptiveCoverage.path.length === 0
          ) {

            console.log(
              "❌ No safe adaptive coverage path found."
            );

            robotStatus.coverageRunning =
              false;

            robotStatus.coveragePaused =
              true;

            robotStatus.lastCommand =
              "STOP";

            clearInterval(
              robotStatus.coverageTimer
            );

            robotStatus.coverageTimer =
              null;

            return;

          }

          // ==========================================
          // REPLACE CURRENT PATH
          // ==========================================

          robotStatus.coveragePath =
            adaptiveCoverage.path;

          robotStatus.coverageTargets =
            adaptiveCoverage.targets;

          robotStatus.coverageTotalCells =
            robotStatus.coverageVisited.length +
            adaptiveCoverage.targets.length;

          robotStatus.coverageCurrentIndex =
            0;

          robotStatus.coverageCurrentPosition =
            currentPosition;

          robotStatus.coverageRunning =
            true;

          robotStatus.coveragePaused =
            false;

          robotStatus.lastCommand =
            "COVERAGE";

          console.log(
            "🔄 Adaptive coverage path generated."
          );

          console.log(
            "New path length:",
            adaptiveCoverage.path.length
          );

          console.log(
            "Remaining target cells:",
            adaptiveCoverage.targets.length
          );

          console.log(
            "📍 Adaptive coverage starting from:",
            currentPosition
          );

          console.log(
            "▶️ Automatically continuing coverage."
          );

          // ==========================================
          // DO NOT MOVE INTO THE BLOCKED CELL
          //
          // The next interval will use the new path.
          // ==========================================

          return;

        }

        // ============================================
        // MOVE ROBOT
        // ============================================

        project.robotPosition =
          [row, col];

        robotStatus.coverageCurrentPosition =
          [row, col];

        // ============================================
        // ADD UNIQUE CELL TO VISITED
        // ============================================

        const alreadyVisited =
          robotStatus.coverageVisited.some(
            (cell) =>
              Number(cell[0]) === row &&
              Number(cell[1]) === col
          );

        if (!alreadyVisited) {

          robotStatus.coverageVisited.push(
            [row, col]
          );

        }

        // ============================================
        // CALCULATE PROGRESS
        // ============================================

        if (
          robotStatus.coverageTotalCells > 0
        ) {

          robotStatus.coverageProgress =
            Math.round(
              (
                robotStatus.coverageVisited.length /
                robotStatus.coverageTotalCells
              ) * 100
            );

        }

        // ============================================
        // ADVANCE PATH INDEX
        // ============================================

        robotStatus.coverageCurrentIndex++;

        // ============================================
        // SAVE PROJECT
        // ============================================

        await project.save();

        console.log(
          `🤖 Simulation moved to [${row}, ${col}] | Progress: ${robotStatus.coverageProgress}%`
        );

        // ============================================
        // CHECK COMPLETION
        // ============================================

        if (
          robotStatus.coverageProgress >= 100
        ) {

          robotStatus.coverageProgress =
            100;

          robotStatus.coverageRunning =
            false;

          robotStatus.coveragePaused =
            false;

          robotStatus.lastCommand =
            "STOP";

          clearInterval(
            robotStatus.coverageTimer
          );

          robotStatus.coverageTimer =
            null;

          console.log(
            "🎉 Coverage simulation completed."
          );

        }

      }, 1000);

  } catch (error) {

    console.error(
      "Coverage Simulation Error:",
      error
    );

    robotStatus.coverageRunning =
      false;

    robotStatus.coveragePaused =
      true;

    if (
      robotStatus.coverageTimer
    ) {

      clearInterval(
        robotStatus.coverageTimer
      );

      robotStatus.coverageTimer =
        null;

    }

  }

};

// =====================================================
// SEND ADAPTIVE COVERAGE PATH TO REAL ROBOT
// =====================================================
//
// Used after the robot reports an obstacle.
//
// The robot must already be stopped while this function
// prepares and sends the replacement path.
// =====================================================

const sendAdaptiveCoveragePathToRobot = async (
  projectId
) => {

  try {

    const robotIP =
      process.env.ESP32_IP;

    const robotPort =
      process.env.ESP32_PORT || 80;

    // ================================================
    // REAL ROBOT CHECK
    // ================================================

    if (
      !robotIP ||
      !robotStatus.connected
    ) {

      console.log(
        "ℹ️ Robot not connected. Adaptive path remains in backend state."
      );

      return {
        sent: false,
        simulation: true,
      };

    }

    // ================================================
    // CURRENT ROBOT POSITION
    // ================================================

    const currentPosition =
      robotStatus.coverageCurrentPosition;

    // ================================================
    // SEND NEW PATH
    // ================================================

    console.log(
      "\n========================================"
    );

    console.log(
      "📡 Sending adaptive coverage path to ESP32"
    );

    console.log(
      "Project:",
      projectId
    );

    console.log(
      "Starting position:",
      currentPosition
    );

    console.log(
      "Path length:",
      robotStatus.coveragePath.length
    );

    console.log(
      "Remaining targets:",
      robotStatus.coverageTargets.length
    );

    console.log(
      "========================================\n"
    );

    const response =
      await axios.post(
        `http://${robotIP}:${robotPort}/coverage`,
        {
          robotId:
            projectId,

          path:
            robotStatus.coveragePath,

          start:
            currentPosition,

          totalCells:
            robotStatus.coverageTotalCells,

          resume:
            true,
        },
        {
          timeout: 10000,
        }
      );

    // ================================================
    // ROBOT ACCEPTED NEW PATH
    // ================================================

    robotStatus.coverageWaitingForReplan =
      false;

    robotStatus.coverageRunning =
      true;

    robotStatus.coveragePaused =
      false;

    robotStatus.lastCommand =
      "COVERAGE";

    console.log(
      "✅ ESP32 accepted adaptive coverage path."
    );

    console.log(
      "▶️ Robot may resume coverage."
    );

    return {
      sent: true,
      simulation: false,
      response: response.data,
    };

  } catch (error) {

    console.error(
      "❌ Failed to send adaptive coverage path to ESP32:"
    );

    console.error(
      error.message
    );

    // ================================================
    // KEEP ROBOT IN WAITING STATE
    // ================================================

    robotStatus.coverageWaitingForReplan =
      true;

    robotStatus.coverageRunning =
      true;

    robotStatus.lastCommand =
      "STOP";

    throw error;

  }

};

// =====================================================
// SEND COVERAGE PATH
// =====================================================

const sendCoveragePath = async (req, res) => {

  try {

    const {
      projectId,
      path,
      start,
    } = req.body;

    // ================================================
    // VALIDATION
    // ================================================

    if (!projectId) {

      return res.status(400).json({
        success: false,
        message:
          "Project ID is required.",
      });

    }

    if (
      !Array.isArray(path) ||
      path.length === 0
    ) {

      return res.status(400).json({
        success: false,
        message:
          "Coverage path is required.",
      });

    }

    const project =
      await Project.findById(
        projectId
      );

    if (!project) {

      return res.status(404).json({
        success: false,
        message:
          "Project not found.",
      });

    }

    // ================================================
    // DETERMINE WHETHER THIS IS A RESUME
    // ================================================

    const isResume =
      robotStatus.coveragePaused &&
      robotStatus.coveragePath.length > 0;

    // ================================================
    // SAVE CURRENT POSITION BEFORE CHANGING IT
    // ================================================

    const previousPosition =
      robotStatus.coverageCurrentPosition;

    // ================================================
    // DETERMINE START POSITION
    // ================================================

    const coverageStart =
      Array.isArray(start) &&
      start.length === 2
        ? start
        : Array.isArray(project.robotPosition) &&
          project.robotPosition.length === 2
        ? project.robotPosition
        : path[0];

    // ================================================
    // STORE COVERAGE STATE
    // ================================================

    robotStatus.coverageRunning =
  true;

robotStatus.coveragePaused =
  false;

robotStatus.coverageWaitingForReplan =
  false;

  // =====================================================
// CALCULATE UNIQUE COVERAGE TARGETS
// =====================================================

const uniqueTargets = [];

for (const cell of path) {
  const exists = uniqueTargets.some(
    (target) =>
      target[0] === cell[0] &&
      target[1] === cell[1]
  );

  if (!exists) {
    uniqueTargets.push(cell);
  }
}

robotStatus.coverageTargets = uniqueTargets;

robotStatus.coverageTotalCells =
  uniqueTargets.length;

    // ================================================
    // NEW COVERAGE
    // ================================================

    if (!isResume) {

      robotStatus.coveragePath =
        path;

      robotStatus.coverageVisited =
        [];

      robotStatus.coverageProgress =
        0;

      robotStatus.coverageCurrentIndex =
        0;

    }

    // ================================================
    // RESUME EXISTING COVERAGE
    // ================================================

    if (isResume) {

      let resumeIndex = -1;

      // ----------------------------------------------
      // Use previous robot position
      // ----------------------------------------------

      if (
        Array.isArray(previousPosition) &&
        previousPosition.length === 2
      ) {

        resumeIndex =
          robotStatus.coveragePath.findIndex(
            (cell) =>
              Number(cell[0]) ===
                Number(previousPosition[0]) &&
              Number(cell[1]) ===
                Number(previousPosition[1])
          );

      }

      // ----------------------------------------------
      // Continue after current position
      // ----------------------------------------------

      if (
        resumeIndex !== -1
      ) {

        robotStatus.coverageCurrentIndex =
          resumeIndex + 1;

      }

    }

    // ================================================
    // UPDATE CURRENT POSITION
    // ================================================

    robotStatus.coverageCurrentPosition =
      coverageStart;

    if (
      Array.isArray(coverageStart) &&
      coverageStart.length === 2
    ) {

      project.robotPosition =
        coverageStart;

    }

    await project.save();

    // ================================================
    // SIMULATION MODE
    // ================================================

    if (
      !process.env.ESP32_IP ||
      !robotStatus.connected
    ) {

      robotStatus.mode =
        "Simulation";

      robotStatus.connected =
        false;

      // ==============================================
      // BUILD UNIQUE COVERAGE TARGET LIST
      // ==============================================

      const uniqueTargets = [];

      for (
        const cell of robotStatus.coveragePath
      ) {

        if (
          !Array.isArray(cell) ||
          cell.length !== 2
        ) {

          continue;

        }

        const exists =
          uniqueTargets.some(
            (target) =>
              Number(target[0]) ===
                Number(cell[0]) &&
              Number(target[1]) ===
                Number(cell[1])
          );

        if (!exists) {

          uniqueTargets.push([
            Number(cell[0]),
            Number(cell[1])
          ]);

        }

      }

      robotStatus.coverageTargets =
        uniqueTargets;

      robotStatus.coverageTotalCells =
        uniqueTargets.length;

      // ==============================================
      // START SIMULATION
      // ==============================================

      simulateCoverageMovement(
        projectId
      );

      return res.json({

        success: true,

        message:
          "Coverage simulation started.",

        mode:
          "Simulation",

        projectId,

        start:
          coverageStart,

        totalCells:
          robotStatus.coverageTotalCells,

        pathLength:
          robotStatus.coveragePath.length,

        coverageRunning:
          robotStatus.coverageRunning,

        coveragePaused:
          robotStatus.coveragePaused,

        coverageProgress:
          robotStatus.coverageProgress,

      });

    }

    // ================================================
    // REAL ESP32
    // ================================================

    const robotIP =
      process.env.ESP32_IP;

    const robotPort =
      process.env.ESP32_PORT || 80;

    const response =
      await axios.post(
        `http://${robotIP}:${robotPort}/coverage`,
        {
          robotId:
            projectId,

          path:
            robotStatus.coveragePath,

          start:
            coverageStart,

          totalCells:
            robotStatus.coverageTotalCells ||
            robotStatus.coveragePath.length,
        },
        {
          timeout: 10000,
        }
      );

    robotStatus.mode =
  "Real Robot";

robotStatus.connected =
  true;

robotStatus.coverageWaitingForReplan =
  false;

robotStatus.coverageRunning =
  true;

robotStatus.coveragePaused =
  false;

robotStatus.lastCommand =
  "COVERAGE";

return res.json({

      success: true,

      message:
        "Coverage path sent to robot.",

      mode:
        "ESP32",

      projectId,

      start:
        coverageStart,

      totalCells:
        robotStatus.coverageTotalCells ||
        robotStatus.coveragePath.length,

      coverageRunning:
        robotStatus.coverageRunning,

      coveragePaused:
        robotStatus.coveragePaused,

      coverageProgress:
        robotStatus.coverageProgress,

      robotResponse:
        response.data,

    });

  } catch (error) {

    console.error(
      "Coverage Send Error:",
      error
    );

    robotStatus.coverageRunning =
      false;

    return res.status(500).json({

      success: false,

      message:
        "Failed to send coverage path.",

      error:
        error.message,

    });

  }

};

// =====================================================
// STOP / PAUSE COVERAGE
// =====================================================

const stopCoverage = async (req, res) => {

  try {

    // ================================================
    // STOP SIMULATION TIMER
    // ================================================

    if (
      robotStatus.coverageTimer
    ) {

      clearInterval(
        robotStatus.coverageTimer
      );

      robotStatus.coverageTimer =
        null;

    }

    robotStatus.coverageRunning =
      false;

    robotStatus.coveragePaused =
      true;

    robotStatus.lastCommand =
      "STOP";

    // ================================================
    // SIMULATION MODE
    // ================================================

    if (
      !process.env.ESP32_IP ||
      !robotStatus.connected
    ) {

      return res.json({

        success: true,

        message:
          "Coverage paused in simulation mode.",

        coverageRunning:
          robotStatus.coverageRunning,

        coveragePaused:
          robotStatus.coveragePaused,

        coverageProgress:
          robotStatus.coverageProgress,

        coverageVisited:
          robotStatus.coverageVisited,

        currentPosition:
          robotStatus.coverageCurrentPosition,

      });

    }

    // ================================================
    // STOP REAL ROBOT
    // ================================================

    const robotIP =
      process.env.ESP32_IP;

    const robotPort =
      process.env.ESP32_PORT || 80;

    await axios.post(

      `http://${robotIP}:${robotPort}/command`,

      {
        command:
          "STOP",
      },

      {
        timeout:
          10000,
      }

    );

    return res.json({

      success: true,

      message:
        "Coverage paused successfully.",

      coverageRunning:
        robotStatus.coverageRunning,

      coveragePaused:
        robotStatus.coveragePaused,

      coverageProgress:
        robotStatus.coverageProgress,

      coverageVisited:
        robotStatus.coverageVisited,

      currentPosition:
        robotStatus.coverageCurrentPosition,

    });

  } catch (error) {

    console.error(
      "Coverage Stop Error:",
      error
    );

    robotStatus.coverageRunning =
      false;

    robotStatus.coveragePaused =
      true;

    return res.status(500).json({

      success: false,

      message:
        "Failed to stop coverage.",

      error:
        error.message,

    });

  }

};

// =====================================================
// UPDATE COVERAGE PROGRESS
// =====================================================

const updateCoverageProgress = async (
  req,
  res
) => {

  try {

    const {
      projectId,
      position,
    } = req.body;

    if (!projectId) {

      return res.status(400).json({
        success: false,
        message:
          "Project ID is required.",
      });

    }

    if (
      !Array.isArray(position) ||
      position.length !== 2
    ) {

      return res.status(400).json({
        success: false,
        message:
          "Valid robot position is required.",
      });

    }

    const project =
      await Project.findById(
        projectId
      );

    if (!project) {

      return res.status(404).json({
        success: false,
        message:
          "Project not found.",
      });

    }

    // ================================================
    // UPDATE CURRENT POSITION
    // ================================================

    project.robotPosition =
      position;

    robotStatus.coverageCurrentPosition =
      position;

      robotStatus.coverageWaitingForReplan =
  false;

    // ================================================
    // ADD TO VISITED CELLS
    // ================================================

    const alreadyVisited =
      robotStatus.coverageVisited.some(
        (cell) =>
          Number(cell[0]) === Number(position[0]) &&
          Number(cell[1]) === Number(position[1])
      );

    if (!alreadyVisited) {

      robotStatus.coverageVisited.push(
        position
      );

    }

    // ================================================
    // CALCULATE PROGRESS
    // ================================================

    const totalCells =
      robotStatus.coverageTotalCells ||
      robotStatus.coveragePath.length;

    if (
      totalCells > 0
    ) {

      robotStatus.coverageProgress =
        Math.round(
          (
            robotStatus.coverageVisited.length /
            totalCells
          ) * 100
        );

    }

    // ================================================
    // CHECK COMPLETION
    // ================================================

    if (
      robotStatus.coverageProgress >= 100
    ) {

      robotStatus.coverageProgress =
        100;

      robotStatus.coverageRunning =
        false;

      robotStatus.coveragePaused =
        false;

      robotStatus.lastCommand =
        "STOP";

    }

    await project.save();

    return res.json({

      success: true,

      position,

      coverageVisited:
        robotStatus.coverageVisited,

      coverageProgress:
        robotStatus.coverageProgress,

      coverageRunning:
        robotStatus.coverageRunning,

      coveragePaused:
        robotStatus.coveragePaused,

      coverageComplete:
        robotStatus.coverageProgress >= 100,

    });

  } catch (error) {

    console.error(
      "Coverage Progress Error:",
      error
    );

    return res.status(500).json({

      success: false,

      message:
        "Failed to update coverage progress.",

      error:
        error.message,

    });

  }

};

// =====================================================
// GET COVERAGE STATUS
// =====================================================

const getCoverageStatus = async (
  req,
  res
) => {

  return res.json({

    success: true,

    coverageWaitingForReplan:
  robotStatus.coverageWaitingForReplan,

    coverageRunning:
      robotStatus.coverageRunning,

    coveragePaused:
      robotStatus.coveragePaused,

    coverageProgress:
      robotStatus.coverageProgress,

    coveragePath:
      robotStatus.coveragePath,

    coverageVisited:
      robotStatus.coverageVisited,

    coverageTargets:
      robotStatus.coverageTargets,

    coverageTotalCells:
      robotStatus.coverageTotalCells,

    currentPosition:
      robotStatus.coverageCurrentPosition,

    currentIndex:
      robotStatus.coverageCurrentIndex,

    complete:
      robotStatus.coverageProgress >= 100,

  });

};

// ================================
// Robot Status
// ================================

const getRobotStatus = (
  req,
  res
) => {

  res.status(200).json({

    success: true,

    robotStatus,

  });

};

// =================================================
// MOVEMENT REPORT
// =================================================

const reportMovement = async (
  req,
  res
) => {

  try {

    const {
      projectId,
      movement,
      distance,
      obstacle,
    } = req.body;

    // ================= VALIDATION =================

    if (!projectId) {

      return res.status(400).json({
        success: false,
        message:
          "Project ID is required.",
      });

    }

    if (!movement) {

      return res.status(400).json({
        success: false,
        message:
          "Movement is required.",
      });

    }

    const validMovements = [
      "FORWARD",
      "BACKWARD",
      "LEFT",
      "RIGHT",
      "STOP",
    ];

    if (
      !validMovements.includes(
        movement
      )
    ) {

      return res.status(400).json({
        success: false,
        message:
          "Invalid movement.",
      });

    }

    // ================= FIND PROJECT =================

    const project =
      await Project.findById(
        projectId
      );

    if (!project) {

      return res.status(404).json({
        success: false,
        message:
          "Project not found.",
      });

    }

    // ================= CURRENT POSITION =================

    if (
      !Array.isArray(
        project.robotPosition
      ) ||
      project.robotPosition.length !== 2
    ) {

      return res.status(400).json({
        success: false,
        message:
          "Robot position has not been set.",
      });

    }

    let row =
      Number(
        project.robotPosition[0]
      );

    let col =
      Number(
        project.robotPosition[1]
      );

    let heading =
      project.robotHeading ||
      "NORTH";

    // ================= DISTANCE =================

    const movementDistance =
      Number(distance) > 0
        ? Number(distance)
        : 1;

    // For now, one movement report represents
    // one grid-cell movement.

    const steps = 1;

    // ================= UPDATE HEADING =================

    if (
      movement === "LEFT"
    ) {

      if (
        heading === "NORTH"
      ) heading = "WEST";

      else if (
        heading === "WEST"
      ) heading = "SOUTH";

      else if (
        heading === "SOUTH"
      ) heading = "EAST";

      else if (
        heading === "EAST"
      ) heading = "NORTH";

    }

    if (
      movement === "RIGHT"
    ) {

      if (
        heading === "NORTH"
      ) heading = "EAST";

      else if (
        heading === "EAST"
      ) heading = "SOUTH";

      else if (
        heading === "SOUTH"
      ) heading = "WEST";

      else if (
        heading === "WEST"
      ) heading = "NORTH";

    }

    // ================= CALCULATE POSITION =================

    if (
      movement === "FORWARD"
    ) {

      if (
        heading === "NORTH"
      ) row -= steps;

      else if (
        heading === "EAST"
      ) col += steps;

      else if (
        heading === "SOUTH"
      ) row += steps;

      else if (
        heading === "WEST"
      ) col -= steps;

    }

    if (
      movement === "BACKWARD"
    ) {

      if (
        heading === "NORTH"
      ) row += steps;

      else if (
        heading === "EAST"
      ) col -= steps;

      else if (
        heading === "SOUTH"
      ) row -= steps;

      else if (
        heading === "WEST"
      ) col += steps;

    }

    // ================= MAP BOUNDARY CHECK =================

    const grid =
      project.grid;

    if (
      row < 0 ||
      col < 0 ||
      row >= grid.length ||
      col >= grid[0].length
    ) {

      return res.status(400).json({

        success: false,

        message:
          "Robot cannot move outside the map.",

        robotPosition:
          project.robotPosition,

        robotHeading:
          project.robotHeading,

      });

    }

    // ================= OBSTACLE CHECK =================

    if (
      Number(grid[row][col]) === 1
    ) {

      return res.status(400).json({

        success: false,

        message:
          "Robot cannot move into an obstacle.",

        robotPosition:
          project.robotPosition,

        robotHeading:
          heading,

      });

    }

    // ================= SAVE =================

    project.robotPosition =
      [row, col];

    project.robotHeading =
      heading;

    await project.save();

    console.log(

      `Robot movement: ${movement} | Position: [${row}, ${col}] | Heading: ${heading} | Distance: ${movementDistance} | Obstacle: ${obstacle}`

    );

    return res.json({

      success: true,

      message:
        "Robot movement recorded successfully.",

      movement,

      distance:
        movementDistance,

      obstacle:
        obstacle || false,

      robotPosition:
        project.robotPosition,

      robotHeading:
        project.robotHeading,

    });

  } catch (error) {

    console.log(
      "Report Movement Error:",
      error
    );

    return res.status(500).json({

      success: false,

      message:
        "Failed to update robot movement.",

      error:
        error.message,

    });

  }

};

// =================================================
// UPDATE ROBOT POSITION
// =================================================

const updateRobotPosition = async (
  req,
  res
) => {

  try {

    const {
      projectId,
      robotPosition
    } = req.body;

    // ==============================
    // VALIDATION
    // ==============================

    if (!projectId) {

      return res.status(400).json({
        success: false,
        message:
          "Project ID is required."
      });

    }

    if (
      !Array.isArray(
        robotPosition
      ) ||
      robotPosition.length !== 2
    ) {

      return res.status(400).json({
        success: false,
        message:
          "Valid robot position is required."
      });

    }

    const row =
      Number(
        robotPosition[0]
      );

    const col =
      Number(
        robotPosition[1]
      );

    if (
      !Number.isInteger(row) ||
      !Number.isInteger(col)
    ) {

      return res.status(400).json({
        success: false,
        message:
          "Robot position must contain valid grid coordinates."
      });

    }

    // ==============================
    // FIND PROJECT
    // ==============================

    const project =
      await Project.findById(
        projectId
      );

    if (!project) {

      return res.status(404).json({
        success: false,
        message:
          "Project not found."
      });

    }

    // ==============================
    // CHECK GRID BOUNDS
    // ==============================

    const grid =
      project.grid;

    if (
      row < 0 ||
      col < 0 ||
      row >= grid.length ||
      col >= grid[0].length
    ) {

      return res.status(400).json({
        success: false,
        message:
          "Robot position is outside the map."
      });

    }

    // ==============================
    // CHECK OBSTACLE
    // ==============================

    if (
      Number(grid[row][col]) === 1
    ) {

      return res.status(400).json({
        success: false,
        message:
          "Robot cannot be placed on an obstacle."
      });

    }

    // ==============================
    // SAVE POSITION
    // ==============================

    project.robotPosition =
      [row, col];

    await project.save();

    return res.json({

      success: true,

      message:
        "Robot position updated successfully.",

      robotPosition:
        project.robotPosition

    });

  } catch (error) {

    console.log(
      "Update Robot Position Error:",
      error
    );

    return res.status(500).json({

      success: false,

      message:
        "Failed to update robot position.",

      error:
        error.message

    });

  }

};

// ================================
// EXPORT
// ================================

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

  getCoverageStatus,

};