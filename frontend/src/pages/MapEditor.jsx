import { useLocation, useParams } from "react-router-dom";
import { useState, useEffect } from "react";
import axios from "axios";
function MapEditor() {
const location = useLocation();
const { id } = useParams();

const {
  grid,
  projectName,
  actualLength,
  actualWidth,
} = location.state || {};

const projectId = id || location.state?.projectId;
  // =====================================================
  // BASIC STATE
  // =====================================================
  const [currentGrid, setCurrentGrid] =
    useState(grid || []);

  const [loading, setLoading] =
    useState(false);
  // =====================================================
  // ROBOT COMMUNICATION
  // =====================================================
  const [robotStatus, setRobotStatus] =
    useState({
      connected: false,
      mode: "Simulation",
      lastCommand: "STOP",
    });

  const [robotConnecting, setRobotConnecting] =
    useState(false);

  const [robotCommandLoading, setRobotCommandLoading] =
    useState(false);

  // =====================================================
  // LIVE SENSOR DATA
  // =====================================================

  const [sensorData, setSensorData] =
    useState({
      ultrasonic: null,
      gas: null,
      temperature: null,
    });

  const [sensorConnected, setSensorConnected] =
    useState(false);

  const [lastSensorUpdate, setLastSensorUpdate] =
    useState(null);

  // =====================================================
  // COVERAGE
  // =====================================================

  const [coveragePath, setCoveragePath] =
  useState([]);

const [coverageVisited, setCoverageVisited] =
  useState([]);

const [coverageRunning, setCoverageRunning] =
  useState(false);

const [coveragePaused, setCoveragePaused] =
  useState(false);

const [coverageProgress, setCoverageProgress] =
  useState(0);

const [coverageWaitingForReplan, setCoverageWaitingForReplan] =
  useState(false);

const [coverageComplete, setCoverageComplete] =
  useState(false);

  // =====================================================
  // REAL WORLD AREA
  // =====================================================

  const [areaLength, setAreaLength] =
  useState(actualLength || "");

const [areaWidth, setAreaWidth] =
  useState(actualWidth || "");

  // =====================================================
  // ROBOT POSITION
  // =====================================================

  const [robotPosition, setRobotPosition] =
    useState(null);

  const [coordinateMode, setCoordinateMode] =
    useState(false);

  const [leftDistance, setLeftDistance] =
    useState("");

  const [rightDistance, setRightDistance] =
    useState("");

  const [frontDistance, setFrontDistance] =
    useState("");

  const [backDistance, setBackDistance] =
    useState("");

  // =====================================================
  // ROBOT OPERATION MODE
  // =====================================================

  const [operationMode, setOperationMode] =
    useState("coverage");

  // =====================================================
  // RESCUE POINTS
  // =====================================================

  const [pointA, setPointA] =
    useState(null);

  const [pointB, setPointB] =
    useState(null);

  const [rescuePath, setRescuePath] =
    useState([]);

  const [visited, setVisited] =
    useState([]);

  const [explanation, setExplanation] =
    useState("");

  // =====================================================
  // HAZARDS
  // =====================================================

  const [hazards, setHazards] =
    useState([]);

  // =====================================================
  // OBSTACLES
  // =====================================================

  const [obstacles, setObstacles] =
    useState([]);

    const [addingObstacle, setAddingObstacle] =
  useState(false);

const [selectedObstacleDistance, setSelectedObstacleDistance] =
  useState(null);

  // =====================================================
  // RECEIVE LIVE ENVIRONMENT FROM ROBOT
  // =====================================================

  const fetchEnvironmentMap = async () => {

    if (!projectId) {

      console.warn(
        "No projectId available. Cannot fetch sensor map."
      );

      return;
    }

    try {

      const res = await axios.get(
        
  `http://localhost:5000/api/sensors/map/${projectId}`
      );

      if (!res.data.success) {
        return;
      }

      // ==============================================
      // UPDATE GRID
      // ==============================================

      if (res.data.grid) {

        setCurrentGrid(
          res.data.grid
        );

      }

      // ==============================================
      // UPDATE HAZARDS
      // ==============================================

      if (res.data.hazards) {

        setHazards(
          res.data.hazards
        );

      }

      // ==============================================
      // UPDATE OBSTACLES
      // ==============================================

      // ==============================================
// UPDATE OBSTACLES
// ==============================================

if (
  res.data.obstacles &&
  res.data.obstacles.length > 0
) {
  setObstacles(
    res.data.obstacles
  );
}

      // ==============================================
      // UPDATE ROBOT POSITION
      // ==============================================

      if (
  Array.isArray(res.data.robotPosition) &&
  res.data.robotPosition.length === 2
) {
  setRobotPosition(
    res.data.robotPosition
  );
}

      // ==============================================
      // UPDATE SENSOR DATA
      // ==============================================

      if (res.data.sensorData) {

        setSensorData(
          res.data.sensorData
        );

      }

      setSensorConnected(true);

      setLastSensorUpdate(
        new Date()
      );

    } catch (error) {

      console.error(
        "Environment map error:",
        error
      );

      setSensorConnected(false);

    }
  };

  // =====================================================
  // LIVE SENSOR POLLING
  // =====================================================

  useEffect(() => {
  if (!projectId) {
    return;
  }

  fetchCoverageStatus();

  const interval = setInterval(() => {
    fetchCoverageStatus();
  }, 2000);

  return () => {
    clearInterval(interval);
  };
}, [projectId]);

  useEffect(() => {

    if (!projectId) {

      console.warn(
        "MapEditor started without projectId."
      );

      return;
    }

    // Fetch immediately
    fetchEnvironmentMap();

    // Fetch every 2 seconds
    const interval =
      setInterval(
        fetchEnvironmentMap,
        2000
      );

    return () => {

      clearInterval(interval);

    };

  }, [projectId]);


 // =====================================================
// FETCH COVERAGE STATUS
// =====================================================

const fetchCoverageStatus = async () => {
  try {
    const res = await axios.get(
      "http://localhost:5000/api/robot/coverage-status"
    );

    if (!res.data?.success) {
      return;
    }

    setCoverageRunning(
      res.data.coverageRunning || false
    );

    setCoveragePaused(
  res.data.coveragePaused || false
);

setCoverageWaitingForReplan(
  res.data.coverageWaitingForReplan || false
);

setCoverageProgress(
  res.data.coverageProgress || 0
);

    setCoverageVisited(
      res.data.coverageVisited || []
    );

    // -----------------------------------------------
    // UPDATE COVERAGE PATH
    // -----------------------------------------------
    // Only replace the frontend path when the backend
    // actually has a path.
    //
    // This prevents the polling request from replacing
    // a newly generated path with [] before coverage
    // has been started.

    if (
      Array.isArray(res.data.coveragePath) &&
      res.data.coveragePath.length > 0
    ) {
      setCoveragePath(
        res.data.coveragePath
      );
    }

    // -----------------------------------------------
    // Update robot position from backend
    // -----------------------------------------------

    if (
      Array.isArray(res.data.currentPosition) &&
      res.data.currentPosition.length === 2
    ) {
      setRobotPosition(
        res.data.currentPosition
      );
    }

    // -----------------------------------------------
    // Detect completion
    // -----------------------------------------------

    setCoverageComplete(
      res.data.complete || false
    );

  } catch (error) {
    console.error(
      "Coverage status error:",
      error
    );
  }
};

  // =====================================================
  // ROBOT CONNECTION
  // =====================================================

  const connectRobot = async () => {

    try {

      setRobotConnecting(true);

      const res = await axios.get(
        "http://localhost:5000/api/robot/connect"
      );

      if (res.data.robotStatus) {

        setRobotStatus(
          res.data.robotStatus
        );

      }

      console.log(
        "Robot connection:",
        res.data
      );

    } catch (error) {

      console.error(
        "Robot connection error:",
        error
      );

      setRobotStatus({

        connected: false,

        mode: "Simulation",

        lastCommand: "STOP",

      });

    } finally {

      setRobotConnecting(false);

    }
  };

  // =====================================================
  // SEND ROBOT COMMAND
  // =====================================================

  const sendRobotCommand = async (
    command
  ) => {

    if (robotCommandLoading) {
      return;
    }

    try {

      setRobotCommandLoading(true);

      const res = await axios.post(
        "http://localhost:5000/api/robot/send-command",
        {
          command,
          projectId,
        }
      );

      if (res.data.robotStatus) {

        setRobotStatus(
          res.data.robotStatus
        );

      }

      console.log(
        "Robot command:",
        command,
        res.data
      );

    } catch (error) {

      console.error(
        "Robot command error:",
        error
      );

    } finally {

      setRobotCommandLoading(false);

    }
  };


  // File: frontend/src/pages/MapEditor.jsx

const saveRobotPosition = async (position) => {

  try {

    const res = await axios.post(
      "http://localhost:5000/api/robot/position",
      {
        projectId,
        robotPosition: position
      }
    );


    if (!res.data.success) {

      alert(
        res.data.message ||
        "Failed to save robot position."
      );

      return false;

    }


    setRobotPosition(
      res.data.robotPosition
    );

    return true;


  } catch (error) {

    console.log(
      "Save Robot Position Error:",
      error
    );


    alert(
      error.response?.data?.message ||
      "Failed to save robot position."
    );


    return false;

  }

};

  // =====================================================
  // ROBOT CLICK
  // =====================================================

  // File: frontend/src/pages/MapEditor.jsx

// =====================================================
// ROBOT CLICK
// =====================================================

const handleRobotClick = async (i, j) => {
  if (currentGrid[i][j] === 1) {
    return;
  }

  const saved = await saveRobotPosition([i, j]);

  if (saved) {
    console.log("Robot position:", [i, j]);
  }
};
  // =====================================================
  // RESCUE POINT CLICK
  // =====================================================

  const handleRescueClick = (
    i,
    j
  ) => {

    if (
      currentGrid[i][j] === 1
    ) {
      return;
    }

    if (!pointA) {

      setPointA([
        i,
        j,
      ]);

      return;
    }

    if (!pointB) {

      setPointB([
        i,
        j,
      ]);

      return;
    }

    setPointA([
      i,
      j,
    ]);

    setPointB(null);

    setRescuePath([]);

    setVisited([]);

    setExplanation("");
  };

  // =====================================================
  // GRID CLICK
  // =====================================================
const handleCellClick = async (i, j) => {
  // =====================================================
  // IGNORE WALL CELLS
  // =====================================================

  if (currentGrid[i][j] === 1) {
    return;
  }

  // =====================================================
  // TEST OBSTACLE PLACEMENT MODE
  // =====================================================

  if (addingObstacle) {
    if (!robotPosition) {
      alert("Set robot position first.");
      return;
    }

    // Do not place obstacle on robot
    if (
      i === robotPosition[0] &&
      j === robotPosition[1]
    ) {
      alert("Cannot place an obstacle on the robot.");
      return;
    }

    // Do not place duplicate obstacle
    const alreadyObstacle = obstacles.some(
      (obstacle) =>
        obstacle[0] === i &&
        obstacle[1] === j
    );

    if (alreadyObstacle) {
      alert("This cell is already an obstacle.");
      return;
    }

    // ===================================================
    // CALCULATE DISTANCE FROM ROBOT
    // ===================================================

    const rowDifference =
      i - robotPosition[0];

    const columnDifference =
      j - robotPosition[1];

    const distance = Math.sqrt(
      Math.pow(rowDifference, 2) +
        Math.pow(columnDifference, 2)
    );

    try {
      // =================================================
      // SAVE OBSTACLE TO BACKEND
      // =================================================

      const res = await axios.post(
        "http://localhost:5000/api/sensors/obstacle",
        {
          projectId,
          obstacle: [i, j],
          distance,
        }
      );

      // =================================================
      // UPDATE GRID
      // =================================================

      if (res.data.grid) {
        setCurrentGrid(res.data.grid);
      }

      // =================================================
      // UPDATE OBSTACLE LIST
      // =================================================

      if (res.data.obstacles) {
        setObstacles(res.data.obstacles);
      } else {
        setObstacles((prev) => [
          ...prev,
          [i, j],
        ]);
      }

      // =================================================
      // SHOW DISTANCE
      // =================================================

      setSelectedObstacleDistance(distance);

      // =================================================
      // EXIT OBSTACLE MODE
      // =================================================

      setAddingObstacle(false);

      console.log(
        "✅ Test obstacle saved:",
        [i, j]
      );

      console.log(
        "📏 Distance from robot:",
        distance
      );
    } catch (error) {
      console.error(
        "❌ Failed to save test obstacle:",
        error
      );

      console.error(
        "Backend response:",
        error.response?.data
      );

      alert(
        error.response?.data?.message ||
          "Failed to save test obstacle."
      );
    }

    return;
  }

  // =====================================================
  // ROBOT POSITION MODE
  // =====================================================

  if (coordinateMode) {
    handleRobotClick(i, j);
    return;
  }

  // =====================================================
  // RESCUE MODE
  // =====================================================

  if (rescueMode) {
    handleRescueClick(i, j);
    return;
  }
};

  // =====================================================
  // SET ROBOT FROM REAL WORLD COORDINATES
  // =====================================================

  const setRobotFromCoordinates = async () => {

    if (
      !areaLength ||
      !areaWidth ||
      !leftDistance ||
      !frontDistance
    ) {

      alert(
        "Enter area length, width, distance from left and distance from front."
      );

      return;
    }

    if (
      !currentGrid.length ||
      !currentGrid[0]?.length
    ) {

      alert(
        "Grid is not available."
      );

      return;
    }

    const rows =
      currentGrid.length;

    const cols =
      currentGrid[0].length;

    const x =
      parseFloat(leftDistance);

    const y =
      parseFloat(frontDistance);

    const realWidth =
      parseFloat(areaWidth);

    const realLength =
      parseFloat(areaLength);

    if (
      isNaN(x) ||
      isNaN(y) ||
      isNaN(realWidth) ||
      isNaN(realLength)
    ) {

      alert(
        "Please enter valid numeric values."
      );

      return;
    }

    if (
      realWidth <= 0 ||
      realLength <= 0
    ) {

      alert(
        "Area length and width must be greater than zero."
      );

      return;
    }

    if (
      x < 0 ||
      y < 0 ||
      x > realWidth ||
      y > realLength
    ) {

      alert(
        "Robot coordinates are outside the defined area."
      );

      return;
    }

    const col =
      Math.floor(
        (x / realWidth) *
          cols
      );

    const row =
      Math.floor(
        (y / realLength) *
          rows
      );

    const safeRow =
      Math.min(
        Math.max(
          row,
          0
        ),
        rows - 1
      );

    const safeCol =
      Math.min(
        Math.max(
          col,
          0
        ),
        cols - 1
      );

    if (
      currentGrid[safeRow][safeCol] ===
      1
    ) {

      alert(
        "The calculated robot position is on an obstacle."
      );

      return;
    }

    const saved = await saveRobotPosition([
  safeRow,
  safeCol,
]);

if (!saved) {
  return;
}

setCoordinateMode(false);

    console.log(
      "Robot real-world coordinates:",
      {
        left: x,
        front: y,
      }
    );

    console.log(
      "Robot grid position:",
      [
        safeRow,
        safeCol,
      ]
    );
  };

  // =====================================================
  // GENERATE COVERAGE PATH
  // =====================================================

  const generateCoveragePath =
    async () => {

      if (!robotPosition) {

        alert(
          "Set robot position first."
        );

        return;
      }

      try {

        setLoading(true);

        const res =
          await axios.post(
            "http://localhost:5000/api/coverage/generate",
            {
              grid:
                currentGrid,

              start:
                robotPosition,
            }
          );

        console.log(
          "Coverage response:",
          res.data
        );

        setCoveragePath(
          res.data.coveragePath || []
        );

        setCoverageVisited([]);

        setCoverageProgress(0);

        setCoverageComplete(false);

        setCoveragePaused(false);

        setCoverageWaitingForReplan(false);

      } catch (error) {

        console.error(
          "Coverage generation error:",
          error
        );

        alert(
          "Coverage path generation failed."
        );

      } finally {

        setLoading(false);

      }
    };

  // =====================================================
  // GET MOVEMENT COMMAND
  // =====================================================

  const getMovementCommand = (
    current,
    next
  ) => {

    const rowDifference =
      next[0] -
      current[0];

    const colDifference =
      next[1] -
      current[1];

    if (
      rowDifference === -1 &&
      colDifference === 0
    ) {

      return "FORWARD";

    }

    if (
      rowDifference === 1 &&
      colDifference === 0
    ) {

      return "BACKWARD";

    }

    if (
      rowDifference === 0 &&
      colDifference === 1
    ) {

      return "RIGHT";

    }

    if (
      rowDifference === 0 &&
      colDifference === -1
    ) {

      return "LEFT";

    }

    return "STOP";
  };
// =====================================================
// START / RESUME COVERAGE
// =====================================================

const startCoverage = async () => {
  if (!coveragePath.length) {
    alert("Generate the coverage path first.");
    return;
  }

  if (coverageRunning) {
    return;
  }

  try {
    setCoverageRunning(true);
    setCoveragePaused(false);
    setCoverageComplete(false);

    // =================================================
    // DETERMINE REMAINING COVERAGE PATH
    // =================================================

    let remainingPath = coveragePath;

    if (coverageVisited.length > 0) {
      const lastVisited =
        coverageVisited[coverageVisited.length - 1];

      const lastVisitedIndex =
        coveragePath.findIndex(
          (cell) =>
            cell[0] === lastVisited[0] &&
            cell[1] === lastVisited[1]
        );

      if (lastVisitedIndex !== -1) {
        remainingPath =
          coveragePath.slice(lastVisitedIndex + 1);
      }
    }

    // =================================================
    // NOTHING LEFT TO COVER
    // =================================================

    if (!remainingPath.length) {
      setCoverageProgress(100);
      setCoverageComplete(true);
      setCoverageRunning(false);

      await sendRobotCommand("STOP");

      console.log("Coverage already completed.");

      return;
    }

    // =================================================
    // SEND COVERAGE PATH TO BACKEND
    // =================================================

    const response = await axios.post(
      "http://localhost:5000/api/robot/send-coverage",
      {
        projectId,
        path: remainingPath,
        start:
          robotPosition ||
          remainingPath[0],
      }
    );

   if (response.data?.success) {
  setCoverageRunning(
    response.data.coverageRunning ?? true
  );

  setCoveragePaused(
    response.data.coveragePaused ?? false
  );

  setCoverageWaitingForReplan(
    response.data.coverageWaitingForReplan ?? false
  );

  setCoverageProgress(
    response.data.coverageProgress ?? 0
  );
}
    console.log(
      "Coverage execution started:",
      response.data
    );

    // =================================================
    // INITIAL PROGRESS
    // =================================================

    if (coveragePath.length > 0) {
      const progress =
        Math.round(
          (coverageVisited.length /
            coveragePath.length) *
            100
        );

      setCoverageProgress(progress);
    }

  } catch (error) {
    console.error(
      "Coverage execution error:",
      error
    );

    setCoverageRunning(false);
    setCoveragePaused(false);

    await sendRobotCommand("STOP");

    alert(
      error.response?.data?.message ||
        "Failed to start coverage."
    );
  }
};


// =====================================================
// STOP / PAUSE COVERAGE
// =====================================================

const stopCoverage = async () => {
  if (!coverageRunning) {
    return;
  }

  try {
    await axios.post(
      "http://localhost:5000/api/robot/stop-coverage"
    );

    setCoverageRunning(false);
    setCoveragePaused(true);

    console.log(
      "Coverage stopped. Current coverage data retained."
    );

  } catch (error) {
    console.error(
      "Stop coverage error:",
      error
    );

    // Even if the backend request fails,
    // stop the frontend coverage state.
    setCoverageRunning(false);
    setCoveragePaused(true);
  }
};


// =====================================================
// RESET COVERAGE
// =====================================================

const resetCoverage = async () => {
  if (coverageRunning) {
    return;
  }

  try {
    await sendRobotCommand("STOP");
  } catch (error) {
    console.error(
      "Stop command error during reset:",
      error
    );
  }

  setCoveragePath([]);

  setCoverageVisited([]);

  setCoverageProgress(0);

  setCoverageRunning(false);

setCoveragePaused(false);

setCoverageWaitingForReplan(false);

setCoverageComplete(false);
};

  // =====================================================
  // DIJKSTRA RESCUE PATH + AI ANALYSIS
  // =====================================================
const generateRescuePath = async () => {
  if (!pointA || !pointB) {
    alert("Select Point A and Point B first.");
    return;
  }

  try {
    setLoading(true);
    setExplanation("");

    const res = await axios.post(
      "http://localhost:5000/api/path/get-path",
      {
        projectId,
        start: pointA,
        end: pointB,
      }
    );

    console.log(
      "Rescue path response:",
      res.data
    );

    setRescuePath(
      res.data.path || []
    );

    setVisited(
      res.data.visited || []
    );

    setExplanation(
      res.data.explanation || ""
    );

  } catch (err) {

    console.error(
      "Rescue path error:",
      err
    );

    alert(
      err.response?.data?.message ||
      "Rescue path generation failed."
    );

  } finally {

    setLoading(false);

  }
};


  // =====================================================
  // RESET RESCUE
  // =====================================================

  const resetRescue =
  () => {

    setPointA(null);

    setPointB(null);

    setRescuePath([]);

    setVisited([]);

    setExplanation("");

  };

  // =====================================================
  // ADD TEST HAZARD
  // =====================================================

  const addTestHazard =
    () => {

      if (!robotPosition) {

        alert(
          "Set robot position first."
        );

        return;
      }

      const hazard = {

        id:
          Date.now(),

        position: [

          robotPosition[0],

          robotPosition[1],

        ],

        type:
          "GAS",

        value:
          "420 ppm",

        severity:
          "HIGH",

        description:
          "MQ-2 detected gas concentration above the defined threshold.",

      };

      setHazards(
        (prev) => [
          ...prev,
          hazard,
        ]
      );
    };

  // =====================================================
  // EMPTY GRID
  // =====================================================

  if (
    !currentGrid.length
  ) {

    return (

      <div className="p-10">

        <h2 className="text-2xl font-bold">

          No map found

        </h2>

      </div>

    );

  }

  // =====================================================
  // UI
  // =====================================================

  return (

    <div className="min-h-screen bg-slate-100">

      {/* =================================================
          HEADER
      ================================================= */}

      <div className="bg-slate-950 text-white px-6 py-4">

        <div className="flex justify-between items-center">

          <div>

            <h1 className="text-xl font-bold text-cyan-400">

              SwarmPath Editor

            </h1>

            <p className="text-sm text-slate-400">

              {projectName}

            </p>

          </div>

          <div className="flex gap-3">

            <button
              onClick={() => {

                setOperationMode(
                  "coverage"
                );

                setCoordinateMode(
                  false
                );

              }}
              className={`px-4 py-2 rounded ${
                operationMode ===
                "coverage"
                  ? "bg-cyan-500"
                  : "bg-slate-700"
              }`}
            >

              Coverage

            </button>

            <button
              onClick={() => {

                setOperationMode(
                  "rescue"
                );

                setCoordinateMode(
                  false
                );

              }}
              className={`px-4 py-2 rounded ${
                operationMode ===
                "rescue"
                  ? "bg-red-500"
                  : "bg-slate-700"
              }`}
            >

              Rescue Mode

            </button>

          </div>

        </div>

      </div>

      {/* =================================================
          MAIN
      ================================================= */}

      <div className="p-6">

        <div className="grid lg:grid-cols-4 gap-6">

          {/* =================================================
              CONTROL PANEL
          ================================================= */}

          <div className="lg:col-span-1">

            <div className="bg-white rounded-2xl shadow-lg p-5">

              <h2 className="text-xl font-bold text-slate-800 mb-5">

                Environment

              </h2>

              {/* =================================================
                  ROBOT CONNECTION
              ================================================= */}

              <div className="bg-slate-950 rounded-xl p-4 mb-6">

                <h3 className="text-white font-bold mb-3">

                  Robot Connection

                </h3>

                <div className="flex items-center gap-2 mb-3">

                  <div
                    className={`w-3 h-3 rounded-full ${
                      robotStatus.connected
                        ? "bg-green-400"
                        : "bg-yellow-400"
                    }`}
                  />

                  <span className="text-sm text-slate-200">

                    {robotStatus.connected
                      ? "ESP32 Connected"
                      : "Simulation Mode"}
                  </span>
                </div>
                <p className="text-xs text-slate-400 mb-3">
                  Mode:
                  {" "}
                  <span className="text-cyan-400">
                    {robotStatus.mode}
                  </span>
                </p>
                <button
                  onClick={connectRobot}
                  disabled={robotConnecting}
                  className="w-full bg-cyan-500 hover:bg-cyan-600 disabled:bg-slate-600 text-white py-2 rounded-lg text-sm"
                >
                  {robotConnecting
                    ? "Connecting..."
                    : "Connect Robot"}
                </button>
              </div>
              {/* =================================================
                  PROJECT ID DEBUG INFO
              ================================================= */}
              <div className="bg-slate-100 rounded-lg p-3 mb-5">
                <p className="text-xs text-slate-500">
                  Project ID
                </p>
                <p className="text-xs font-mono text-slate-700 break-all">
                  {projectId || "Not available"}
                </p>
              </div>
              {/* =================================================
                  AREA
              ================================================= */}
              <label className="block text-sm font-semibold text-slate-700 mb-1">
                Actual Area Length
              </label>
              <input
                type="number"
                min="0"
                step="0.1"
                placeholder="Length (m)"
                value={areaLength}
                onChange={(e) =>
                  setAreaLength(
                    e.target.value
                  )
                }
                className="w-full border border-slate-300 rounded-lg px-3 py-2 mb-4 text-slate-800 bg-white focus:ring-2 focus:ring-cyan-400 outline-none"
              />
              <label className="block text-sm font-semibold text-slate-700 mb-1">
                Actual Area Width
              </label>
              <input
                type="number"
                min="0"
                step="0.1"
                placeholder="Width (m)"
                value={areaWidth}
                onChange={(e) =>
                  setAreaWidth(
                    e.target.value
                  )
                }
                className="w-full border border-slate-300 rounded-lg px-3 py-2 mb-5 text-slate-800 bg-white focus:ring-2 focus:ring-cyan-400 outline-none"
              />
              <hr className="mb-5" />
              {/* =================================================
                  ROBOT POSITION
              ================================================= */}
              <h3 className="font-bold text-slate-800 mb-3">
                Robot Position
              </h3>
              <button
                onClick={() => {
                  setCoordinateMode(
                    !coordinateMode
                  );
                  setOperationMode(
                    "coverage"
                  );
                }}
                className="w-full bg-purple-500 hover:bg-purple-600 text-white py-2 rounded-lg mb-4"
              >
                {coordinateMode
                  ? "Click Map to Place Robot"
                  : "Place Robot on Map"}
              </button>
              <div className="mb-3">
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  Distance from LEFT (m)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  placeholder="e.g. 5.5"
                  value={leftDistance}
                  onChange={(e) =>
                    setLeftDistance(
                      e.target.value
                    )
                  }
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-slate-800 bg-white focus:ring-2 focus:ring-cyan-400 outline-none"
                />
              </div>
              <div className="mb-3">
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  Distance from FRONT (m)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  placeholder="e.g. 3.2"
                  value={frontDistance}
                  onChange={(e) =>
                    setFrontDistance(
                      e.target.value
                    )
                  }
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-slate-800 bg-white focus:ring-2 focus:ring-cyan-400 outline-none"
                />
              </div>
              <div className="mb-3">
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  Distance from RIGHT
                  <span className="text-xs text-gray-400">
                    {" "}Optional
                  </span>
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  placeholder="Reference only"
                  value={rightDistance}
                  onChange={(e) =>
                    setRightDistance(
                      e.target.value
                    )
                  }
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-slate-800 bg-white focus:ring-2 focus:ring-cyan-400 outline-none"
                />
              </div>
              <div className="mb-4">
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  Distance from BACK
                  <span className="text-xs text-gray-400">
                    {" "}Optional
                  </span>
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  placeholder="Reference only"
                  value={backDistance}
                  onChange={(e) =>
                    setBackDistance(
                      e.target.value
                    )
                  }
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-slate-800 bg-white focus:ring-2 focus:ring-cyan-400 outline-none"
                />
              </div>
              <button
                onClick={
                  setRobotFromCoordinates
                }
                className="w-full bg-cyan-500 hover:bg-cyan-600 text-white py-2 rounded-lg"
              >
                Set Robot Position
              </button>
              {/* =================================================
                  MANUAL ROBOT CONTROL
              ================================================= */}
              <div className="mt-6 border-t pt-5">
                <h3 className="font-bold mb-3 text-slate-800">
                  Manual Robot Control
                </h3>
                <div className="grid grid-cols-3 gap-2">
                  <div />
                  <button
                    onClick={() =>
                      sendRobotCommand(
                        "FORWARD"
                      )
                    }
                    disabled={
                      robotCommandLoading
                    }
                    className="bg-blue-500 hover:bg-blue-600 disabled:bg-slate-300 text-white py-2 rounded-lg"
                  >
                    ↑
                  </button>
                  <div />
                  <button
                    onClick={() =>
                      sendRobotCommand(
                        "LEFT"
                      )
                    }
                    disabled={
                      robotCommandLoading
                    }
                    className="bg-blue-500 hover:bg-blue-600 disabled:bg-slate-300 text-white py-2 rounded-lg"
                  >
                    ←
                  </button>
                  <button
                    onClick={() =>
                      sendRobotCommand(
                        "STOP"
                      )
                    }
                    className="bg-red-500 hover:bg-red-600 text-white py-2 rounded-lg"
                  >
                    STOP
                  </button>
                  <button
                    onClick={() =>
                      sendRobotCommand(
                        "RIGHT"
                      )
                    }
                    disabled={
                      robotCommandLoading
                    }
                    className="bg-blue-500 hover:bg-blue-600 disabled:bg-slate-300 text-white py-2 rounded-lg"
                  >
                    →
                  </button>
                  <div />
                  <button
                    onClick={() =>
                      sendRobotCommand(
                        "BACKWARD"
                      )
                    }
                    disabled={
                      robotCommandLoading
                    }
                    className="bg-blue-500 hover:bg-blue-600 disabled:bg-slate-300 text-white py-2 rounded-lg"
                  >
                    ↓
                  </button>
                  <div />
                </div>
                <p className="text-xs text-slate-500 mt-3 text-center">
                  Last command:
                  {" "}
                  <span className="font-bold">
                    {robotStatus.lastCommand}
                  </span>
                </p>
              </div>
              {/* =================================================
    COVERAGE
================================================= */}

{operationMode === "coverage" && (

  <div className="mt-6 border-t pt-5">

    <h3 className="font-bold mb-3 text-slate-800">
      Autonomous Coverage
    </h3>

    <p className="text-sm text-gray-500 mb-4">
      The robot will systematically
      cover all reachable free cells.
    </p>

    {/* ==============================================
        ROBOT POSITION
    ============================================== */}

    <div className="bg-slate-100 p-3 rounded-lg mb-4">

      <p className="text-sm text-slate-700">

        Robot:
        {" "}

        {robotPosition
          ? `Grid (${robotPosition[0]}, ${robotPosition[1]})`
          : "Not set"}

      </p>

    </div>

    {/* ==============================================
        GENERATE COVERAGE
    ============================================== */}

    <button
      onClick={
        generateCoveragePath
      }
      disabled={
        !robotPosition ||
        coverageRunning ||
        loading
      }
      className="w-full bg-cyan-500 hover:bg-cyan-600 disabled:bg-slate-300 text-white py-2 rounded-lg mb-2"
    >

      {loading
        ? "Generating..."
        : "Generate Coverage Path"}

    </button>

    {/* ==============================================
        START / RESUME COVERAGE
    ============================================== */}

    {!coverageRunning && !coveragePaused && !coverageComplete && (

      <button
        onClick={
          startCoverage
        }
        disabled={
          !coveragePath.length
        }
        className="w-full bg-green-500 hover:bg-green-600 disabled:bg-slate-300 text-white py-2 rounded-lg mb-2"
      >

        Start Coverage

      </button>

    )}

    {/* ==============================================
        STOP COVERAGE
    ============================================== */}

    {coverageRunning && (

      <button
        onClick={
          stopCoverage
        }
        className="w-full bg-red-500 hover:bg-red-600 text-white py-2 rounded-lg mb-2"
      >

        Stop Coverage

      </button>

    )}

    {/* ==============================================
        RESUME COVERAGE
    ============================================== */}

    {coveragePaused && !coverageComplete && (

      <button
        onClick={
          startCoverage
        }
        disabled={
          !coveragePath.length
        }
        className="w-full bg-green-500 hover:bg-green-600 disabled:bg-slate-300 text-white py-2 rounded-lg mb-2"
      >

        Resume Coverage

      </button>

    )}

    {/* ==============================================
        RESET COVERAGE
    ============================================== */}

    <button
      onClick={
        resetCoverage
      }
      disabled={
        coverageRunning
      }
      className="w-full bg-slate-700 hover:bg-slate-800 disabled:bg-slate-300 text-white py-2 rounded-lg"
    >

      Reset Coverage

    </button>

    {/* ==============================================
        COVERAGE INFORMATION
    ============================================== */}

    {(coveragePath.length > 0 ||
      coverageRunning ||
      coveragePaused ||
      coverageComplete) && (

      <div className="mt-5">

        <div className="flex justify-between text-sm mb-1">

          <span className="font-semibold text-slate-700">
            Coverage Progress
          </span>

          <span className="font-bold text-cyan-600">
            {coverageProgress}%
          </span>

        </div>

        <div className="w-full h-3 bg-slate-200 rounded-full overflow-hidden">

          <div
            className="h-full bg-cyan-500 transition-all duration-300"
            style={{
              width:
                `${coverageProgress}%`,
            }}
          />

        </div>

        {/* ==========================================
            COVERAGE DATA RETAINED
        ========================================== */}

        <div className="mt-3 bg-slate-100 rounded-lg p-3">

          <p className="text-xs text-slate-500">
            Coverage cells
          </p>

          <p className="text-sm font-semibold text-slate-700">
            {coverageVisited.length}
            {" / "}
            {coveragePath.length}
          </p>

        </div>

      </div>

    )}

    {/* ==============================================
        PAUSED MESSAGE
    ============================================== */}

    {coveragePaused && !coverageComplete && (

      <div className="mt-4 bg-orange-50 border border-orange-300 text-orange-700 p-3 rounded-lg text-sm">

        <p className="font-bold">
          ⏸ Coverage paused
        </p>

        <p className="mt-1">
          Coverage data has been retained.
          You can resume from the current
          progress.
        </p>

      </div>

    )}

    {/* ==============================================
        COMPLETE MESSAGE
    ============================================== */}

    {coverageComplete && (

      <div className="mt-4 bg-green-100 border border-green-300 text-green-700 p-3 rounded-lg text-sm">

        ✅ Coverage completed successfully.

      </div>

    )}

  </div>

)}
              {/* =================================================
                  RESCUE
              ================================================= */}
              {operationMode ===
                "rescue" && (
                <div className="mt-6 border-t pt-5">
                  <h3 className="font-bold mb-3 text-slate-800">
                    Rescue Operation
                  </h3>
                  <p className="text-sm text-slate-600 mb-3">
                    Click a free cell to select
                    <span className="font-bold text-green-600">
                      {" "}Point A
                    </span>
                    , then another free cell for
                    <span className="font-bold text-red-600">
                      {" "}Point B
                    </span>.
                  </p>
                  <div className="bg-slate-100 p-3 rounded-lg mb-3">
                    <p className="text-slate-700">
                      Point A:
                      {" "}
                      {pointA
                        ? `(${pointA[0]}, ${pointA[1]})`
                        : "Not selected"}
                    </p>
                    <p className="text-slate-700">
                      Point B:
                      {" "}
                      {pointB
                        ? `(${pointB[0]}, ${pointB[1]})`
                        : "Not selected"}
                    </p>
                  </div>
                  <button
                    onClick={
                      generateRescuePath
                    }
                    disabled={
                      loading ||
                      !pointA ||
                      !pointB
                    }
                    className="w-full bg-red-500 hover:bg-red-600 disabled:bg-slate-300 text-white py-2 rounded-lg mb-2"
                  >
                    {loading
                      ? "Calculating..."
                      : "Find Shortest Path"}
                  </button>

                  <button
                    onClick={
                      resetRescue
                    }
                    className="w-full bg-slate-700 hover:bg-slate-800 text-white py-2 rounded-lg"
                  >
                    Reset Rescue
                  </button>
                </div>
              )}
              {/* =================================================
                  LIVE SENSOR DATA
              ================================================= */}

              <div className="mt-8 border-t pt-5">
                <div className="flex justify-between items-center mb-3">
                  <h3 className="font-bold text-slate-800">
                    Live Sensor Data
                  </h3>
                  <div className="flex items-center gap-2">
                    <div
                      className={`w-2.5 h-2.5 rounded-full ${
                        sensorConnected
                          ? "bg-green-500 animate-pulse"
                          : "bg-red-500"
                      }`}
                    />
                    <span className="text-xs text-slate-500">
                      {sensorConnected
                        ? "Receiving"
                        : "Waiting"}
                    </span>
                  </div>
                </div>
                {/* ULTRASONIC */}
                <div className="bg-slate-100 rounded-lg p-3 mb-2">
                  <div className="flex justify-between">
                    <span className="text-sm font-semibold">
                      Ultrasonic
                    </span>
                    <span className="text-sm">
                      {sensorData.ultrasonic !==
                      null
                        ? `${sensorData.ultrasonic} cm`
                        : "--"}
                    </span>
                  </div>
                </div>
                {/* GAS */}
                <div className="bg-slate-100 rounded-lg p-3 mb-2">
                  <div className="flex justify-between">
                    <span className="text-sm font-semibold">
                      Gas
                    </span>
                    <span className="text-sm">
                      {sensorData.gas !==
                      null
                        ? `${sensorData.gas} ppm`
                        : "--"}
                    </span>
                  </div>
                </div>
                {/* TEMPERATURE */}
                <div className="bg-slate-100 rounded-lg p-3 mb-3">
                  <div className="flex justify-between">
                    <span className="text-sm font-semibold">
                      Temperature
                    </span>
                    <span className="text-sm">
                      {sensorData.temperature !==
                      null
                        ? `${sensorData.temperature} °C`
                        : "--"}
                    </span>
                  </div>
                </div>
                {lastSensorUpdate && (
                  <p className="text-xs text-gray-400 text-center mb-4">
                    Last update:
                    {" "}
                    {lastSensorUpdate.toLocaleTimeString()}
                  </p>
                )}
                {/* TEST CONTROLS */}
                <p className="text-xs text-gray-500 mb-3">
                  Development / simulation controls
                </p>
                <button
  onClick={() => {

    if (!robotPosition) {

      alert(
        "Set robot position first."
      );

      return;
    }

    setAddingObstacle(
      (prev) => !prev
    );

    setSelectedObstacleDistance(
      null
    );
  }}
  className={`w-full ${
    addingObstacle
      ? "bg-red-500 hover:bg-red-600"
      : "bg-orange-500 hover:bg-orange-600"
  } text-white py-2 rounded-lg mb-2`}
>
  {addingObstacle
    ? "✕ Cancel Obstacle Placement"
    : "+ Test Obstacle"}
</button>

{addingObstacle && (
  <p className="text-xs text-orange-600 bg-orange-50 border border-orange-200 rounded-lg p-3 mb-2">
    🧱 Obstacle placement mode active.
    <br />
    Click any free cell on the map.
  </p>
)}

{selectedObstacleDistance !== null && (
  <div className="text-xs text-slate-600 bg-slate-100 rounded-lg p-3 mb-2">
    <p className="font-semibold">
      Last Test Obstacle
    </p>

    <p>
      Distance from robot:{" "}
      {selectedObstacleDistance.toFixed(2)}
      {" "}cells
    </p>
  </div>
)}

                <button
                  onClick={
                    addTestHazard
                  }
                  className="w-full bg-yellow-500 hover:bg-yellow-600 text-white py-2 rounded-lg"
                >
                  + Test Gas Hazard
                </button>
              </div>
            </div>
          </div>
          {/* =================================================
              MAP
          ================================================= */}
          <div className="lg:col-span-3">
            <div className="bg-white rounded-2xl shadow-lg p-5">
              <div className="flex justify-between mb-4">
                <div>
                  <h2 className="text-xl font-bold text-slate-800">
                    Environment Map
                  </h2>
                  <p className="text-sm text-gray-500">
                    {areaLength &&
                    areaWidth
                      ? `${areaLength}m × ${areaWidth}m`
                      : "Actual dimensions not defined"}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-slate-400">
                    Environment Sync
                  </p>
                  <p
                    className={`text-sm font-semibold ${
                      sensorConnected
                        ? "text-green-600"
                        : "text-red-500"
                    }`}
                  >
                    {sensorConnected
                      ? "LIVE"
                      : "OFFLINE"}
                  </p>
                </div>
              </div>
              {/* =================================================
                  GRID
              ================================================= */}
              <div
                className="grid gap-[2px] bg-slate-300 p-2 rounded shadow-lg w-fit mx-auto"
                style={{
                  gridTemplateColumns:
                    `repeat(${currentGrid[0].length}, 24px)`,
                }}
              >
                {currentGrid.map(
                  (row, i) =>
                    row.map(
                      (_, j) => {
                        const isRobot =
                          robotPosition?.[0] ===
                            i &&
                          robotPosition?.[1] ===
                            j;
                        const isA =
                          pointA?.[0] === i &&
                          pointA?.[1] === j;

                        const isB =
                          pointB?.[0] === i &&
                          pointB?.[1] === j;
                        const isRescuePath =
                          rescuePath.some(
                            (p) =>
                              p[0] === i &&
                              p[1] === j
                          );
                        const isVisited =
                          visited.some(
                            (v) =>
                              v[0] === i &&
                              v[1] === j
                          );
                        const isCoverageVisited =
                          coverageVisited.some(
                            (v) =>
                              v[0] === i &&
                              v[1] === j
                          );
                        const obstacle =
                          obstacles.find(
                            (o) =>
                              o[0] === i &&
                              o[1] === j
                          );
                        const hazard =
                          hazards.find(
                            (h) =>
                              h.position?.[0] ===
                                i &&
                              h.position?.[1] ===
                                j
                          );
                        return (
                          <div
                            key={`${i}-${j}`}
                            onClick={() =>
                              handleCellClick(
                                i,
                                j
                              )
                            }
                            className="group w-6 h-6 flex items-center justify-center text-[13px] cursor-pointer relative"
                            style={{
  backgroundColor:
    isRobot
      ? "#a855f7"
      : obstacle
      ? "#f97316"
      : currentGrid[i][j] === 1
      ? "black"
      : isA
      ? "#22c55e"
      : isB
      ? "#ef4444"
      : hazard
      ? "#facc15"
      : isRescuePath
      ? "#38bdf8"
      : isVisited
      ? "#bae6fd"
      : isCoverageVisited
      ? "#86efac"
      : "white",

  border:
    isRobot && isCoverageVisited
      ? "3px solid #22c55e"
      : "1px solid #e2e8f0",
}}
                          >
                            {isRobot &&
                              "🤖"}
                            {isA &&
                              !isRobot &&
                              "A"}
                            {isB &&
                              !isRobot &&
                              "B"}
                            {hazard &&
                              !isRobot &&
                              "⚠️"}
                            {hazard && (
                              <div className="hidden group-hover:block absolute z-50 bg-slate-900 text-white text-xs p-3 rounded-lg w-56 left-7 top-0 shadow-xl">
                                <p className="font-bold text-yellow-400 mb-1">
                                  {hazard.type}
                                </p>
                                <p>
                                  Value:
                                  {" "}
                                  {hazard.value}
                                </p>
                                <p>
                                  Severity:
                                  {" "}
                                  {hazard.severity}
                                </p>
                                <p className="mt-1 text-slate-300">
                                  {hazard.description}
                                </p>
                              </div>
                            )}
                            {obstacle && !isRobot && (
                              <div className="hidden group-hover:block absolute z-40 bg-slate-900 text-white text-xs p-2 rounded left-7 top-0 whitespace-nowrap">
                                Obstacle detected
                              </div>
                            )}
                          </div>
                        );
                      }
                    )
                )}
              </div>
              {/* =================================================
                  LEGEND
              ================================================= */}
              <div className="flex flex-wrap gap-5 mt-6 text-sm text-slate-700">
                <div>🟪 Robot</div>
                <div>🟧 Obstacle</div>
                <div>⚠️ Hazard</div>
                <div>🟩 Point A</div>
                <div>🟥 Point B</div>
                <div>🟦 Rescue Path</div>
                <div>🩵 Dijkstra Visited</div>
                <div>🟢 Coverage Visited</div>
              </div>
              {/* =================================================
                  ROBOT STATUS
              ================================================= */}
              <div className="mt-6 bg-slate-950 rounded-xl p-4">
                <div className="flex justify-between items-center">
                  <div>
                    <p className="text-sm text-slate-400">
                      Robot Status
                    </p>
                    <p className="text-lg font-bold text-white">
                      {robotStatus.mode}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm text-slate-400">
                      Last Command
                    </p>
                    <p className="text-lg font-bold text-cyan-400">
                      {robotStatus.lastCommand}
                    </p>
                  </div>
                </div>
              </div>
              {/* =================================================
                  LIVE ROBOT INFORMATION
              ================================================= */}
              <div className="mt-6 grid md:grid-cols-3 gap-4">
                <div className="bg-purple-50 border border-purple-200 rounded-xl p-4">
                  <p className="text-sm text-purple-500">
                    Robot Position
                  </p>
                  <p className="text-lg font-bold text-purple-700">
                    {robotPosition
                      ? `(${robotPosition[0]}, ${robotPosition[1]})`
                      : "--"}

                  </p>
                </div>
                <div className="bg-orange-50 border border-orange-200 rounded-xl p-4">
                  <p className="text-sm text-orange-500">
                    Obstacles
                  </p>
                  <p className="text-lg font-bold text-orange-700">
                    {obstacles.length}
                  </p>
                </div>
                <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-4">
                  <p className="text-sm text-yellow-600">
                    Hazards
                  </p>
                  <p className="text-lg font-bold text-yellow-700">
                    {hazards.length}
                  </p>
                </div>
              </div>
              {/* =================================================
    COVERAGE STATUS
================================================= */}

{coverageRunning &&
  !coverageWaitingForReplan && (
    <div className="mt-6 bg-cyan-50 border border-cyan-200 rounded-xl p-4">

      <div className="flex items-center gap-3">

        <div className="w-3 h-3 bg-cyan-500 rounded-full animate-pulse" />

        <p className="font-semibold text-cyan-700">
          Robot is autonomously
          scanning the environment...
        </p>

      </div>

      <p className="text-sm text-cyan-600 mt-2">
        Coverage:
        {" "}
        {coverageProgress}%
      </p>

    </div>
  )}

{/* =================================================
    WAITING FOR ADAPTIVE REPLAN
================================================= */}

{coverageWaitingForReplan && (
  <div className="mt-6 bg-orange-50 border border-orange-300 rounded-xl p-4">

    <div className="flex items-center gap-3">

      <div className="w-3 h-3 bg-orange-500 rounded-full animate-pulse" />

      <p className="font-bold text-orange-700">
        🛑 Robot waiting for new path
      </p>

    </div>

    <p className="text-sm text-orange-600 mt-2">
      An obstacle was detected.
      The robot has stopped while the
      backend generates a new adaptive
      coverage path.
    </p>

    <p className="text-sm font-semibold text-orange-700 mt-2">
      Current coverage:
      {" "}
      {coverageProgress}%
    </p>

  </div>
)}

{coverageComplete && (
  <div className="mt-6 bg-green-50 border border-green-300 rounded-xl p-4">

    <p className="font-bold text-green-700">
      ✓ Entire accessible area covered
    </p>

    <p className="text-sm text-green-600 mt-1">
      Sensor-detected obstacles
      and hazards can now be
      inspected on the environment
      map.
    </p>

  </div>
)}
              {/* =================================================
                  AI ANALYSIS
              ================================================= */}
              <div className="mt-8">
                {explanation ? (
                  <div className="bg-slate-950 rounded-2xl shadow-lg p-6">
                    <div className="flex items-center gap-3 mb-4">
                      <div className="w-10 h-10 rounded-full bg-cyan-500 flex items-center justify-center text-xl">
                        🤖
                      </div>
                      <div>
                        <h3 className="text-xl font-bold text-cyan-400">
                          AI Path Analysis
                        </h3>
                        <p className="text-sm text-slate-400">
                          Gemini analysis of the rescue route
                        </p>
                      </div>
                    </div>
                    <div className="bg-slate-900 rounded-xl p-5">
                      <p className="text-slate-200 leading-7 whitespace-pre-line">
                        {explanation}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="bg-white rounded-2xl shadow p-6 text-center">
                    <p className="text-slate-500">Find a rescue path to generate AI analysis.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
export default MapEditor;