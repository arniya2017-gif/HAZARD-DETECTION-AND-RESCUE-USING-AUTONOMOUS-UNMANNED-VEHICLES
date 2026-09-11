const axios = require("axios");
const Project = require("../models/Project");
const robotStatus = require("../utils/robotState");

const {
  generateAdaptiveCoveragePath,
} = require("../utils/coverage");

// =====================================================
// RECEIVE SENSOR DATA FROM ROBOT
// =====================================================

const receiveSensorData = async (
  req,
  res
) => {

  try {

    const {
      projectId,
      robotPosition,
      ultrasonic,
      gas,
      temperature,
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

    const project =
      await Project.findById(
        projectId
      );

    if (!project) {

      return res.status(404).json({

        success: false,

        message:
          "Project not found",

      });

    }

    const row =
      Number(robotPosition[0]);

    const col =
      Number(robotPosition[1]);

    // =================================================
    // SAVE ROBOT POSITION
    // =================================================

    project.robotPosition = [
      row,
      col,
    ];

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

    };

    // =================================================
    // ULTRASONIC STATUS
    // =================================================

    let obstacleDetected =
      false;

    const obstacleThreshold =
      20;

    if (
      ultrasonic !== undefined &&
      ultrasonic !== null
    ) {

      obstacleDetected =
        Number(ultrasonic) <=
        obstacleThreshold;

    }

    // =================================================
    // GAS HAZARD
    // =================================================

    let gasHazard =
      null;

    if (
      gas !== undefined &&
      gas !== null
    ) {

      const gasValue =
        Number(gas);

      const gasThreshold =
        400;

      if (
        gasValue >=
        gasThreshold
      ) {

        gasHazard = {

          id:
            Date.now(),

          position: [
            row,
            col,
          ],

          type:
            "GAS",

          value:
            `${gasValue} ppm`,

          severity:
            gasValue >= 800
              ? "CRITICAL"
              : "HIGH",

          description:
            "MQ-2 detected gas concentration above the defined threshold.",

        };

      }

    }

    // =================================================
    // TEMPERATURE HAZARD
    // =================================================

    let temperatureHazard =
      null;

    if (
      temperature !== undefined &&
      temperature !== null
    ) {

      const temperatureValue =
        Number(temperature);

      const temperatureThreshold =
        50;

      if (
        temperatureValue >=
        temperatureThreshold
      ) {

        temperatureHazard = {

          id:
            Date.now() +
            1,

          position: [
            row,
            col,
          ],

          type:
            "TEMPERATURE",

          value:
            `${temperatureValue} °C`,

          severity:
            temperatureValue >= 70
              ? "CRITICAL"
              : "HIGH",

          description:
            "LM35 detected a temperature above the defined threshold.",

        };

      }

    }

    // =================================================
    // SAVE HAZARDS
    // =================================================

    if (
      !project.hazards
    ) {

      project.hazards = [];

    }

    if (
      gasHazard
    ) {

      project.hazards.push(
        gasHazard
      );

    }

    if (
      temperatureHazard
    ) {

      project.hazards.push(
        temperatureHazard
      );

    }

    // =================================================
    // SAVE PROJECT
    // =================================================

    await project.save();

    // =================================================
    // RESPONSE
    // =================================================

    return res.json({

      success: true,

      message:
        "Sensor data processed successfully.",

      robotPosition: [
        row,
        col,
      ],

      sensorData: {

        ultrasonic:
          project.sensorData.ultrasonic,

        gas:
          project.sensorData.gas,

        temperature:
          project.sensorData.temperature,

      },

      obstacleDetected:
        obstacleDetected,

      gasHazard:
        gasHazard,

      temperatureHazard:
        temperatureHazard,

      grid:
        project.grid,

      obstacles:
        project.obstacles || [],

      hazards:
        project.hazards || [],

    });

  } catch (error) {

    console.error(
      "Sensor Error:",
      error
    );

    return res.status(500).json({

      success: false,

      message:
        "Sensor data processing failed.",

      error:
        error.message,

    });

  }

};

// =====================================================
// GET ENVIRONMENT MAP
// =====================================================

const getEnvironmentMap =
  async (
    req,
    res
  ) => {

    try {

      const {
        projectId,
      } = req.params;

      const project =
        await Project.findById(
          projectId
        );

      if (!project) {

        return res.status(404).json({

          success: false,

          message:
            "Project not found",

        });

      }

      return res.json({

        success: true,

        grid:
          project.grid,

        hazards:
          project.hazards || [],

        obstacles:
          project.obstacles || [],

        robotPosition:
          project.robotPosition || null,

        sensorData:
          project.sensorData || {

            ultrasonic: null,

            gas: null,

            temperature: null,

          },

      });

    } catch (error) {

      console.error(
        "Environment Map Error:",
        error
      );

      return res.status(500).json({

        success: false,

        message:
          "Failed to retrieve environment map",

        error:
          error.message,

      });

    }

  };

// =====================================================
// COVERAGE OBSTACLE DETECTION
// =====================================================
//
// REAL ROBOT FLOW:
//
// 1. ESP32 detects obstacle.
// 2. ESP32 reports obstacle to backend.
// 3. Backend marks obstacle on project map.
// 4. Backend immediately sends STOP to ESP32.
// 5. Robot remains stopped.
// 6. Backend generates adaptive coverage path.
// 7. Backend sends new path to ESP32.
// 8. ONLY after successful path delivery:
//       robot is allowed to continue.
//
// The robot must NEVER continue using the old path.
// =====================================================

const reportObstacle = async (
  req,
  res
) => {

  try {

    const {
      projectId,
      distance,
      obstacle,
    } = req.body;

    // =================================================
    // VALIDATION
    // =================================================

    if (!projectId) {

      return res.status(400).json({

        success: false,

        message:
          "Project ID is required.",

      });

    }

    if (
      distance === undefined ||
      distance === null
    ) {

      return res.status(400).json({

        success: false,

        message:
          "Obstacle distance is required.",

      });

    }

    const obstacleDistance =
      Number(distance);

    if (
      Number.isNaN(
        obstacleDistance
      ) ||
      obstacleDistance <= 0
    ) {

      return res.status(400).json({

        success: false,

        message:
          "Invalid obstacle distance.",

      });

    }

    // =================================================
    // GET PROJECT
    // =================================================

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

    // =================================================
    // CHECK ROBOT POSITION
    // =================================================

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

    const row =
      Number(
        project.robotPosition[0]
      );

    const col =
      Number(
        project.robotPosition[1]
      );

    // =================================================
    // GET ROBOT HEADING
    // =================================================

    const heading =
      project.robotHeading ||
      "NORTH";

    // =================================================
    // DETERMINE OBSTACLE POSITION
    // =================================================
    //
    // Manual test:
    //     obstacle = [row, col]
    //
    // Real robot:
    //     obstacle is omitted
    //     -> calculate cell ahead using heading
    // =================================================

    let obstacleRow;
    let obstacleCol;

    if (
      Array.isArray(obstacle) &&
      obstacle.length === 2
    ) {

      // ===============================================
      // MANUAL TEST OBSTACLE
      // ===============================================

      obstacleRow =
        Number(
          obstacle[0]
        );

      obstacleCol =
        Number(
          obstacle[1]
        );

      if (
        !Number.isInteger(
          obstacleRow
        ) ||
        !Number.isInteger(
          obstacleCol
        )
      ) {

        return res.status(400).json({

          success: false,

          message:
            "Invalid obstacle position.",

        });

      }

    } else {

      // ===============================================
      // REAL ULTRASONIC OBSTACLE
      // ===============================================

      obstacleRow =
        row;

      obstacleCol =
        col;

      if (
        heading === "NORTH"
      ) {

        obstacleRow =
          row - 1;

      }

      else if (
        heading === "SOUTH"
      ) {

        obstacleRow =
          row + 1;

      }

      else if (
        heading === "EAST"
      ) {

        obstacleCol =
          col + 1;

      }

      else if (
        heading === "WEST"
      ) {

        obstacleCol =
          col - 1;

      }

    }

    // =================================================
    // CHECK MAP BOUNDARY
    // =================================================

    if (
      obstacleRow < 0 ||
      obstacleCol < 0 ||
      obstacleRow >=
        project.grid.length ||
      obstacleCol >=
        project.grid[0].length
    ) {

      return res.status(400).json({

        success: false,

        message:
          "Detected obstacle is outside the map.",

        robotPosition:
          project.robotPosition,

        robotHeading:
          heading,

      });

    }

    // =================================================
    // MARK OBSTACLE ON MAP
    // =================================================

    project.grid[
      obstacleRow
    ][
      obstacleCol
    ] = 1;

    // =================================================
    // SAVE OBSTACLE POSITION
    // =================================================

    if (
      !Array.isArray(
        project.obstacles
      )
    ) {

      project.obstacles = [];

    }

    const alreadyExists =
      project.obstacles.some(
        (existingObstacle) =>
          Array.isArray(existingObstacle) &&
          Number(existingObstacle[0]) ===
            obstacleRow &&
          Number(existingObstacle[1]) ===
            obstacleCol
      );

    if (!alreadyExists) {

      project.obstacles.push([
        obstacleRow,
        obstacleCol,
      ]);

    }

    // =================================================
    // ADAPTIVE COVERAGE
    // =================================================

    let adaptiveCoverage =
      null;

    // =================================================
    // ONLY REPLAN DURING COVERAGE
    // =================================================

    if (
      robotStatus.coverageRunning
    ) {

      console.log(
        "\n========================================"
      );

      console.log(
        "🛑 COVERAGE OBSTACLE DETECTED"
      );

      console.log(
        "Obstacle:",
        [obstacleRow, obstacleCol]
      );

      console.log(
        "Distance:",
        obstacleDistance
      );

      console.log(
        "Robot position:",
        project.robotPosition
      );

      console.log(
        "Robot heading:",
        heading
      );

      console.log(
        "========================================"
      );

      // =================================================
      // REAL ROBOT CONNECTION
      // =================================================

      const robotIP =
        process.env.ESP32_IP;

      const robotPort =
        process.env.ESP32_PORT || 80;

      // =================================================
      // PUT ROBOT INTO WAITING STATE
      // =================================================

      robotStatus.coverageWaitingForReplan =
        true;

      robotStatus.coverageRunning =
        true;

      robotStatus.coveragePaused =
        false;

      robotStatus.lastCommand =
        "STOP";

      // =================================================
      // STOP REAL ROBOT IMMEDIATELY
      // =================================================

      if (
        robotIP &&
        robotStatus.connected
      ) {

        try {

          console.log(
            "🛑 Sending STOP command to ESP32..."
          );

          await axios.post(

            `http://${robotIP}:${robotPort}/command`,

            {
              command:
                "STOP",
            },

            {
              timeout:
                5000,
            }

          );

          console.log(
            "✅ ESP32 stopped."
          );

        } catch (stopError) {

          console.error(
            "❌ Failed to send STOP command:",
            stopError.message
          );

          // =============================================
          // SAFETY:
          // Backend still considers robot stopped.
          // No new path will be sent until generated.
          // =============================================

          robotStatus.lastCommand =
            "STOP";

        }

      } else {

        console.log(
          "ℹ️ Simulation mode: stop handled internally."
        );

      }

      // =================================================
      // CURRENT ROBOT POSITION
      // =================================================

      const currentPosition =
        Array.isArray(
          robotStatus.coverageCurrentPosition
        ) &&
        robotStatus.coverageCurrentPosition.length === 2
          ? robotStatus.coverageCurrentPosition
          : project.robotPosition;

      // =================================================
      // BUILD ADAPTIVE GRID
      // =================================================

      const adaptiveGrid =
        project.grid.map(
          (gridRow) =>
            gridRow.map(
              (cell) =>
                Number(cell)
            )
        );

      // =================================================
      // ADD ALL STORED OBSTACLES
      // =================================================

      if (
        Array.isArray(
          project.obstacles
        )
      ) {

        for (
          const storedObstacle of
            project.obstacles
        ) {

          if (
            !Array.isArray(
              storedObstacle
            ) ||
            storedObstacle.length !== 2
          ) {

            continue;

          }

          const storedRow =
            Number(
              storedObstacle[0]
            );

          const storedCol =
            Number(
              storedObstacle[1]
            );

          if (
            Number.isInteger(
              storedRow
            ) &&
            Number.isInteger(
              storedCol
            ) &&
            storedRow >= 0 &&
            storedCol >= 0 &&
            storedRow <
              adaptiveGrid.length &&
            storedCol <
              adaptiveGrid[0].length
          ) {

            adaptiveGrid[
              storedRow
            ][
              storedCol
            ] = 1;

          }

        }

      }

      // =================================================
      // GENERATE ADAPTIVE COVERAGE PATH
      // =================================================

      console.log(
        "🔄 Generating adaptive coverage path..."
      );

      adaptiveCoverage =
        generateAdaptiveCoveragePath(
          adaptiveGrid,
          currentPosition,
          robotStatus.coverageVisited
        );

      // =================================================
      // CHECK WHETHER SAFE PATH EXISTS
      // =================================================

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

        robotStatus.coverageWaitingForReplan =
          false;

        robotStatus.lastCommand =
          "STOP";

        await project.save();

        return res.status(200).json({

          success: true,

          message:
            "Obstacle detected. Robot stopped because no safe coverage path is available.",

          obstacle: [
            obstacleRow,
            obstacleCol,
          ],

          distance:
            obstacleDistance,

          robotPosition:
            project.robotPosition,

          robotHeading:
            heading,

          grid:
            project.grid,

          obstacles:
            project.obstacles || [],

          coverageRunning:
            false,

          coveragePaused:
            true,

          coverageWaitingForReplan:
            false,

          robotStopped:
            true,

          adaptiveCoverage:
            null,

        });

      }

      // =================================================
      // STORE NEW ADAPTIVE PATH
      // =================================================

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

      // =================================================
      // SAVE MAP BEFORE SENDING NEW PATH
      // =================================================

      await project.save();

      // =================================================
      // REAL ROBOT:
      // SEND NEW PATH WHILE ROBOT IS STOPPED
      // =================================================

      if (
        robotIP &&
        robotStatus.connected
      ) {

        try {

          console.log(
            "📡 Sending adaptive coverage path to ESP32..."
          );

          const response =
            await axios.post(

              `http://${robotIP}:${robotPort}/coverage`,

              {
                robotId:
                  project._id.toString(),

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
                timeout:
                  10000,
              }

            );

          console.log(
            "✅ Adaptive path successfully delivered to ESP32."
          );

          console.log(
            "ESP32 response:",
            response.data
          );

          // =============================================
          // ONLY NOW ALLOW ROBOT TO CONTINUE
          // =============================================

          robotStatus.coverageWaitingForReplan =
            false;

          robotStatus.coverageRunning =
            true;

          robotStatus.coveragePaused =
            false;

          robotStatus.lastCommand =
            "COVERAGE";

          console.log(
            "▶️ Robot may continue coverage."
          );

        } catch (pathError) {

          console.error(
            "❌ Failed to send adaptive path to ESP32:",
            pathError.message
          );

          // =============================================
          // SAFETY:
          // Robot MUST remain stopped.
          // =============================================

          robotStatus.coverageWaitingForReplan =
            true;

          robotStatus.coverageRunning =
            true;

          robotStatus.coveragePaused =
            false;

          robotStatus.lastCommand =
            "STOP";

          console.log(
            "🛑 Robot remains stopped. Waiting for successful path delivery."
          );

        }

      } else {

        // =================================================
        // SIMULATION
        // =================================================

        robotStatus.coverageWaitingForReplan =
          false;

        robotStatus.coverageRunning =
          true;

        robotStatus.coveragePaused =
          false;

        robotStatus.lastCommand =
          "COVERAGE";

        console.log(
          "▶️ Simulation coverage continuing with adaptive path."
        );

      }

    } else {

      // =================================================
      // OBSTACLE OUTSIDE COVERAGE
      // =================================================

      await project.save();

      console.log(
        "🧱 Obstacle recorded outside active coverage."
      );

    }

    // =================================================
    // SAVE PROJECT
    // =================================================

    await project.save();

    // =================================================
    // RESPONSE
    // =================================================

    return res.json({

      success: true,

      message:
        robotStatus.coverageRunning
          ? "Coverage obstacle detected, robot stopped, and adaptive path processed."
          : "Obstacle detected and map updated.",

      obstacle: [
        obstacleRow,
        obstacleCol,
      ],

      distance:
        obstacleDistance,

      robotPosition:
        project.robotPosition,

      robotHeading:
        heading,

      grid:
        project.grid,

      obstacles:
        project.obstacles || [],

      coverageObstacle:
        robotStatus.coverageRunning,

      robotStopped:
        robotStatus.lastCommand ===
        "STOP",

      coverageRunning:
        robotStatus.coverageRunning,

      coveragePaused:
        robotStatus.coveragePaused,

      coverageWaitingForReplan:
        robotStatus.coverageWaitingForReplan || false,

      coverageProgress:
        robotStatus.coverageProgress,

      coverageVisited:
        robotStatus.coverageVisited,

      currentPosition:
        robotStatus.coverageCurrentPosition,

      adaptiveCoverage:
        adaptiveCoverage
          ? {

              path:
                adaptiveCoverage.path,

              pathLength:
                adaptiveCoverage.path.length,

              remainingCells:
                adaptiveCoverage.targets.length,

              start:
                robotStatus.coverageCurrentPosition,

            }
          : null,

    });

  } catch (error) {

    console.error(
      "Coverage Obstacle Error:",
      error
    );

    // =================================================
    // SAFETY ON UNEXPECTED ERROR
    // =================================================

    if (
      robotStatus.coverageRunning
    ) {

      robotStatus.coverageWaitingForReplan =
        true;

      robotStatus.lastCommand =
        "STOP";

    }

    return res.status(500).json({

      success: false,

      message:
        "Failed to process coverage obstacle.",

      error:
        error.message,

      robotStopped:
        robotStatus.lastCommand ===
        "STOP",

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