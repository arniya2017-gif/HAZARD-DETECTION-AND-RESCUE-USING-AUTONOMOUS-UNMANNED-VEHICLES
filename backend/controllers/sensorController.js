const Project = require("../models/Project");
const robotStatus = require("../utils/robotState");
const {
  findReturnHomePath,
} = require("../utils/returnHome");
const {
  generateAdaptiveCoveragePath,
} = require("../utils/coverage");
// =====================================================
// ROBOT SELECTION HELPERS
// =====================================================
const getRobotId = (req) => {
  const robotId =
    req.body?.robotId ||
    req.query?.robotId ||
    "R1";

  if (!["R1", "R2"].includes(robotId)) {
    return null;
  }

  return robotId;
};
const getRobotState = (robotId) =>
  robotStatus.robots[robotId];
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
// RECEIVE SENSOR DATA FROM ROBOT
// =====================================================
const receiveSensorData = async (req, res) => {
  try {
    const robotId = getRobotId(req);

    if (!robotId) {
      return res.status(400).json({
        success: false,
        message: "robotId must be R1 or R2.",
      });
    }
    const state = getRobotState(robotId);
    const {
  projectId,
  robotPosition,
  ultrasonic,
  gas,
  temperature,
  humidity,
} = req.body;
    // =================================================
    // VALIDATION
    // =================================================
    if (
      !projectId ||
      !robotPosition ||
      !Array.isArray(robotPosition) ||
      robotPosition.length !== 2
    ) {
      return res.status(400).json({
        success: false,
        message:
          "projectId and valid robotPosition are required",
      });
    }
    // =================================================
    // FIND PROJECT
    // =================================================
    const project = await Project.findById(projectId);
    if (!project) {
      return res.status(404).json({
        success: false,
        message: "Project not found",
      });
    }
    const row = Number(robotPosition[0]);
    const col = Number(robotPosition[1]);
    // =================================================
    // SAVE ROBOT POSITION
    // =================================================
    // Store the selected robot's position independently.
project.set(
  `robotPositions.${robotId}`,
  [row, col]
);
// Keep legacy R1 position for backward compatibility.
if (robotId === "R1") {
  project.robotPosition = [row, col];
}
state.coverageCurrentPosition = [row, col];
    // =================================================
    // SAVE LATEST SENSOR DATA
    // =================================================
    project.sensorData = {
      ultrasonic:
        ultrasonic !== undefined &&
        ultrasonic !== null
          ? Number(ultrasonic)
          : null,

      gas:
        gas !== undefined &&
        gas !== null
          ? Number(gas)
          : null,

      temperature:
        temperature !== undefined &&
        temperature !== null
          ? Number(temperature)
          : null,

      humidity:
        humidity !== undefined && humidity !== null
        ? Number(humidity)
        : null,
    };

    
    // =================================================
    // RECORD SENSOR READINGS AT THE CURRENT MAP CELL
    // =================================================

    if (!Array.isArray(project.cellSensorReadings)) {
      project.cellSensorReadings = [];
    }

    project.cellSensorReadings.push({
      row,
      col,
      robotId,

      ultrasonic: project.sensorData.ultrasonic,
      gas: project.sensorData.gas,
      temperature: project.sensorData.temperature,
      humidity: project.sensorData.humidity,

      recordedAt: new Date(),
    });

    project.markModified("cellSensorReadings");


    // =================================================
    // ULTRASONIC STATUS
    // =================================================
    let obstacleDetected = false;

    const obstacleThreshold = 20;

    if (
      ultrasonic !== undefined &&
      ultrasonic !== null
    ) {
      obstacleDetected =
        Number(ultrasonic) <= obstacleThreshold;
    }
    
    // =====================================================
    // HAZARD DETECTION AND HISTORY
    // =====================================================

    if (!Array.isArray(project.hazards)) {
      project.hazards = [];
    }

    const now = new Date();

    // Create, update, or clear a hazard at a specific cell.
    const processHazard = ({
      type,
      reading,
      threshold,
      criticalThreshold,
      unit,
      description,
      idOffset,
    }) => {
      // Missing or invalid readings must not clear hazards.
      if (
        reading === undefined ||
        reading === null ||
        reading === "" ||
        !Number.isFinite(Number(reading))
      ) {
        return null;
      }

      const value = Number(reading);

      const existingIndex = project.hazards.findIndex(
        (hazard) =>
          hazard.type === type &&
          hazard.position?.[0] === row &&
          hazard.position?.[1] === col &&
          hazard.status !== "CLEARED"
      );

      // Reading is normal: preserve the record and mark it cleared.
      if (value < threshold) {
        if (existingIndex !== -1) {
          project.hazards[existingIndex].status = "CLEARED";
          project.hazards[existingIndex].clearedAt = now;
        }

        return null;
      }

      // Reading is above threshold: update an existing active
      // hazard rather than creating a duplicate.
      const severity =
        value >= criticalThreshold ? "CRITICAL" : "HIGH";

      if (existingIndex !== -1) {
        const existingHazard = project.hazards[existingIndex];

        existingHazard.value = `${value} ${unit}`;
        existingHazard.severity = severity;
        existingHazard.description = description;
        existingHazard.status = "ACTIVE";
        existingHazard.lastDetectedAt = now;
        existingHazard.clearedAt = null;

        return existingHazard;
      }

      // No active hazard exists at this cell: create a new record.
      const newHazard = {
        id: Date.now() + idOffset,
        position: [row, col],
        type,
        value: `${value} ${unit}`,
        severity,
        description,
        status: "ACTIVE",
        firstDetectedAt: now,
        lastDetectedAt: now,
        clearedAt: null,
      };

      project.hazards.push(newHazard);

      return newHazard;
    };

    const gasHazard = processHazard({
      type: "GAS",
      reading: gas,
      threshold: 400,
      criticalThreshold: 800,
      unit: "ppm",
      description:
        "MQ-2 detected gas concentration above the defined threshold.",
      idOffset: 0,
    });

    const temperatureHazard = processHazard({
      type: "TEMPERATURE",
      reading: temperature,
      threshold: 50,
      criticalThreshold: 70,
      unit: "°C",
      description:
        "LM35 detected a temperature above the defined threshold.",
      idOffset: 1,
    });


    // =================================================
    // SAVE PROJECT
    // =================================================

    await project.save();

    // =================================================
    // RESPONSE
    // =================================================

    return res.json({
      success: true,

      robotId,

      message:
        "Sensor data processed successfully.",

      robotPosition: [row, col],

      sensorData: {
        ultrasonic: project.sensorData.ultrasonic,
        gas: project.sensorData.gas,
        temperature: project.sensorData.temperature,
        humidity: project.sensorData.humidity,
      },

      obstacleDetected,

      gasHazard,

      temperatureHazard,

      grid: project.grid,

      obstacles: project.obstacles || [],

      hazards: project.hazards || [],
    });

  } catch (error) {
    console.error("Sensor Error:", error);

    return res.status(500).json({
      success: false,

      message:
        "Sensor data processing failed.",

      error: error.message,
    });
  }
};

// =====================================================
// GET ENVIRONMENT MAP
// =====================================================

const getEnvironmentMap = async (req, res) => {
  try {
    const { projectId } = req.params;

    const project = await Project.findById(projectId);

    if (!project) {
      return res.status(404).json({
        success: false,
        message: "Project not found",
      });
    }

    return res.json({
      success: true,

      grid: project.grid,

      hazards: (project.hazards || []).filter(
  (hazard) => hazard.status !== "CLEARED"
),
hazardHistory: project.hazards || [],

      obstacles: project.obstacles || [],

      cellSensorReadings: project.cellSensorReadings || [],

      robotPosition: project.robotPosition || null,

      sensorData: {
  ultrasonic: project.sensorData?.ultrasonic ?? null,
  gas: project.sensorData?.gas ?? null,
  temperature: project.sensorData?.temperature ?? null,
  humidity: project.sensorData?.humidity ?? null,
},
    });

  } catch (error) {
    console.error("Environment Map Error:", error);

    return res.status(500).json({
      success: false,

      message: "Failed to retrieve environment map",

      error: error.message,
    });
  }
};

// =====================================================
// COVERAGE OBSTACLE DETECTION
// =====================================================
//
// REAL ROBOT FLOW:
//
// 1. ESP32 detects an obstacle and stops locally.
// 2. ESP32 reports the obstacle to this endpoint.
// 3. Backend marks the obstacle on the shared project map.
// 4. Backend generates an adaptive coverage path for
//    the reporting robot.
// 5. Backend returns the new path in the response.
// 6. ESP32 validates and accepts the replacement path.
// 7. ESP32 resumes only after accepting the new path.
//
// This endpoint does not send a separate STOP command
// or POST the replacement path to the ESP32.
// =====================================================


const reportObstacle = async (req, res) => {
  const robotId = getRobotId(req);
  if (!robotId) {
    return res.status(400).json({
      success: false,
      message: "robotId must be R1 or R2.",
    });
  }

  const state = getRobotState(robotId);

  try {
    const { projectId, distance, obstacle, robotHeading } = req.body;

    const obstacleDistance = Number(distance);

    if (
      !projectId ||
      !Number.isFinite(obstacleDistance) ||
      obstacleDistance <= 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Valid projectId and obstacle distance are required.",
      });
    }

    const project = await Project.findById(projectId);

    if (!project || !Array.isArray(project.grid) || !project.grid.length) {
      return res.status(404).json({
        success: false,
        message: "Project or project grid not found.",
      });
    }

    const position =
      Array.isArray(state.coverageCurrentPosition) &&
      state.coverageCurrentPosition.length === 2
        ? state.coverageCurrentPosition
        : project.robotPositions?.[robotId] ||
          (robotId === "R1" ? project.robotPosition : null);

    if (
      !Array.isArray(position) ||
      position.length !== 2 ||
      !position.every((value) => Number.isInteger(Number(value)))
    ) {
      return res.status(400).json({
        success: false,
        message: "Valid current robot position is unavailable.",
      });
    }

    const row = Number(position[0]);
    const col = Number(position[1]);
    const heading = String(
      robotHeading || project.robotHeadings?.[robotId] ||
      project.robotHeading || "NORTH"
    ).toUpperCase();

    const directions = {
      NORTH: [-1, 0],
      SOUTH: [1, 0],
      EAST: [0, 1],
      WEST: [0, -1],
    };

    if (!directions[heading]) {
      return res.status(400).json({
        success: false,
        message: "Invalid robot heading.",
      });
    }

    let obstacleRow;
    let obstacleCol;

    if (Array.isArray(obstacle) && obstacle.length === 2) {
      obstacleRow = Number(obstacle[0]);
      obstacleCol = Number(obstacle[1]);
    } else {
      obstacleRow = row + directions[heading][0];
      obstacleCol = col + directions[heading][1];
    }

    const gridHeight = project.grid.length;
    const gridWidth = project.grid[0]?.length || 0;

    if (
      !Number.isInteger(obstacleRow) ||
      !Number.isInteger(obstacleCol) ||
      obstacleRow < 0 ||
      obstacleCol < 0 ||
      obstacleRow >= gridHeight ||
      obstacleCol >= gridWidth
    ) {
      return res.status(400).json({
        success: false,
        message: "Obstacle position is outside the map.",
        robotPosition: [row, col],
        robotHeading: heading,
      });
    }

    // Mark the obstacle and persist the nested grid mutation.
    project.grid[obstacleRow][obstacleCol] = 1;

    if (!Array.isArray(project.obstacles)) {
      project.obstacles = [];
    }

    const alreadyStored = project.obstacles.some(
      (cell) =>
        Array.isArray(cell) &&
        Number(cell[0]) === obstacleRow &&
        Number(cell[1]) === obstacleCol
    );

    if (!alreadyStored) {
      project.obstacles.push([obstacleRow, obstacleCol]);
    }

    project.set(`robotPositions.${robotId}`, [row, col]);
    if (robotId === "R1") {
      project.robotPosition = [row, col];
    }

    project.markModified("grid");
    project.markModified("obstacles");

    let adaptiveCoverage = null;

    // =====================================================
// RETURN-HOME OBSTACLE HANDLING
// =====================================================

if (state.returnHomeActive) {
  state.returnHomeWaitingForReplan = true;
  state.lastCommand = "STOP";

  const homePosition =
    project.robotStartPositions?.[robotId];

  if (
    !Array.isArray(homePosition) ||
    homePosition.length !== 2
  ) {
    await project.save();

    state.returnHomeActive = false;
    state.returnHomeWaitingForReplan = false;
    state.returnHomeError = "Original home position is unavailable.";

    return res.status(200).json({
      success: true,
      robotId,
      message: "Obstacle recorded, but the robot's home position is unavailable.",
      obstacle: [obstacleRow, obstacleCol],
      robotPosition: [row, col],
      robotStopped: true,
      returnHome: null,
    });
  }

  const returnGrid = project.grid.map((gridRow) =>
    gridRow.map((cell) => Number(cell))
  );

  // The robot's current cell is a valid starting point,
  // even if the obstacle report concerns that cell.
  returnGrid[row][col] = 0;

  const returnPath = findReturnHomePath(
    returnGrid,
    [row, col],
    homePosition
  );

  await project.save();

  if (!returnPath.length) {
    state.returnHomeActive = false;
    state.returnHomeWaitingForReplan = false;
    state.returnHomePath = [];
    state.returnHomeError =
      "No safe route to the original home position was found.";
    state.lastCommand = "STOP";

    return res.status(200).json({
      success: true,
      robotId,
      message: "Obstacle recorded, but no safe return-home route was found. Robot remains stopped.",
      obstacle: [obstacleRow, obstacleCol],
      robotPosition: [row, col],
      robotStopped: true,
      returnHome: null,
    });
  }

  state.returnHomePath = returnPath;
  state.returnHomeCurrentIndex = 0;
  state.returnHomeWaitingForReplan = true;
  state.returnHomeError = null;

  return res.json({
    success: true,
    robotId,
    message: "Obstacle recorded. A new return-home route is ready.",
    obstacle: [obstacleRow, obstacleCol],
    robotPosition: [row, col],
    robotStopped: true,
    returnHome: {
      path: returnPath,
      pathLength: returnPath.length,
      start: [row, col],
      destination: homePosition,
    },
  });
}

    if (state.coverageRunning || state.coverageWaitingForReplan) {
      // Keep the robot in a waiting state while a replacement path
      // is being prepared. Do not pretend it has already resumed.
      state.coverageWaitingForReplan = true;
      state.lastCommand = "STOP";

      const adaptiveGrid = project.grid.map((gridRow) =>
        gridRow.map((cell) => Number(cell))
      );

      // Preserve the robot's normal assigned half during ordinary
      // coverage replanning. HARP takeover planning is separate.
      const splitColumn = Math.ceil(gridWidth / 2);

      for (let r = 0; r < gridHeight; r++) {
        for (let c = 0; c < gridWidth; c++) {
          const outsideArea =
            robotId === "R1" ? c >= splitColumn : c < splitColumn;

          const isCurrent =
            r === row && c === col;

          if (outsideArea && !isCurrent) {
            adaptiveGrid[r][c] = 1;
          }
        }
      }

      // Reapply all known obstacles after area masking.
      for (const cell of project.obstacles) {
        if (!Array.isArray(cell) || cell.length !== 2) continue;

        const r = Number(cell[0]);
        const c = Number(cell[1]);

        if (
          Number.isInteger(r) &&
          Number.isInteger(c) &&
          r >= 0 &&
          c >= 0 &&
          r < gridHeight &&
          c < gridWidth
        ) {
          adaptiveGrid[r][c] = 1;
        }
      }

      // The robot's current cell must remain a valid starting cell.
      adaptiveGrid[row][col] = 0;

      adaptiveCoverage = generateAdaptiveCoveragePath(
        adaptiveGrid,
        [row, col],
        state.coverageVisited || []
      );

      console.log("[ADAPTIVE PATH DEBUG]", {
  robotId,
  currentPosition: [row, col],
  visitedCount: (state.coverageVisited || []).length,
  pathLength: adaptiveCoverage?.path?.length,
  path: adaptiveCoverage?.path,
});

      if (
        !adaptiveCoverage ||
        !Array.isArray(adaptiveCoverage.path) ||
        adaptiveCoverage.path.length === 0
      ) {
        await project.save();

        state.coverageRunning = false;
        state.coveragePaused = true;
        state.coverageWaitingForReplan = false;
        state.lastCommand = "STOP";

        return res.status(200).json({
          success: true,
          robotId,
          message: "Obstacle recorded, but no safe replacement path was found.",
          obstacle: [obstacleRow, obstacleCol],
          robotPosition: [row, col],
          robotHeading: heading,
          grid: project.grid,
          obstacles: project.obstacles,
          robotStopped: true,
          coverageRunning: false,
          coveragePaused: true,
          coverageWaitingForReplan: false,
          adaptiveCoverage: null,
        });
      }

      // Save the candidate route in backend state. Keep the waiting
      // flag set until the ESP32 accepts the route.
      state.coveragePath = adaptiveCoverage.path;
      state.coverageTargets = adaptiveCoverage.targets || [];
      state.coverageCurrentPosition = [row, col];
      state.coverageCurrentIndex = 0;

      if (!state.coverageTotalCells) {
        state.coverageTotalCells =
          (state.coverageVisited || []).length +
          state.coverageTargets.length;
      }

      state.coverageRunning = true;
      state.coveragePaused = false;
      state.coverageWaitingForReplan = true;
      state.lastCommand = "STOP";
    }

    await project.save();

    return res.json({
      success: true,
      robotId,
      message: adaptiveCoverage
        ? "Obstacle recorded. Replacement path is ready for ESP32 acceptance."
        : "Obstacle recorded and map updated.",
      obstacle: [obstacleRow, obstacleCol],
      distance: obstacleDistance,
      robotPosition: [row, col],
      robotHeading: heading,
      grid: project.grid,
      obstacles: project.obstacles || [],
      coverageRunning: state.coverageRunning,
      coveragePaused: state.coveragePaused,
      coverageWaitingForReplan:
        state.coverageWaitingForReplan || false,
      robotStopped: true,
      adaptiveCoverage: adaptiveCoverage
        ? {
            path: adaptiveCoverage.path,
            pathLength: adaptiveCoverage.path.length,
            remainingCells: (adaptiveCoverage.targets || []).length,
            start: [row, col],
          }
        : null,
    });
  } catch (error) {
    console.error("Coverage Obstacle Error:", error);

    state.coverageWaitingForReplan = true;
    state.lastCommand = "STOP";

    return res.status(500).json({
      success: false,
      robotId,
      message: "Failed to process coverage obstacle.",
      error: error.message,
      robotStopped: true,
    });
  }
};
// =====================================================
// EXPORT
// =====================================================
module.exports = {
  receiveSensorData,
  getEnvironmentMap,
  reportObstacle,
};