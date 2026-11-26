import { useLocation, useParams } from "react-router-dom";
import { useState, useEffect, useCallback } from "react";
import axios from "axios";

const API = "http://localhost:5000/api";
const ROBOT_IDS = ["R1", "R2"];

const createRobotState = () => ({
  status: "Checking...",
  connected: false,
  mode: "Simulation",
  lastCommand: "STOP",
  position: null,
  connecting: false,
  commandLoading: false,
  coveragePath: [],
  coverageVisited: [],
  coverageRunning: false,
  coveragePaused: false,
  coverageWaitingForReplan: false,
  coverageProgress: 0,
  coverageComplete: false,
  loadingPath: false,
});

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
  // GENERAL STATE
  // =====================================================

  const [currentGrid, setCurrentGrid] = useState(grid || []);
  const [loading, setLoading] = useState(false);

  const [activeRobotId, setActiveRobotId] = useState("R1");

  const [robots, setRobots] = useState({
    R1: createRobotState(),
    R2: createRobotState(),
  });

  const updateRobot = useCallback((robotId, updates) => {
    setRobots((previous) => ({
      ...previous,
      [robotId]: {
        ...previous[robotId],
        ...updates,
      },
    }));
  }, []);

  const activeRobot = robots[activeRobotId];

  // =====================================================
  // AREA DIMENSIONS
  // =====================================================

  const [areaLength, setAreaLength] = useState(actualLength || "");
  const [areaWidth, setAreaWidth] = useState(actualWidth || "");

  const [coordinateMode, setCoordinateMode] = useState(false);

  const [leftDistance, setLeftDistance] = useState("");
  const [rightDistance, setRightDistance] = useState("");
  const [frontDistance, setFrontDistance] = useState("");
  const [backDistance, setBackDistance] = useState("");

  const [testHazards, setTestHazards] = useState([]);

  const [hoveredCell, setHoveredCell] = useState(null);
const [tooltipPosition, setTooltipPosition] = useState({
  top: 10,
  left: 10,
});

  // =====================================================
  // OPERATION MODE
  // =====================================================

  const [operationMode, setOperationMode] = useState("coverage");

  // =====================================================
  // RESCUE MODE — WEBSITE ONLY
  // =====================================================

  const [pointA, setPointA] = useState(null);
  const [pointB, setPointB] = useState(null);
  const [rescuePath, setRescuePath] = useState([]);
  const [visited, setVisited] = useState([]);
  const [explanation, setExplanation] = useState("");

  const [cellSensorReadings, setCellSensorReadings] = useState([]);

  // =====================================================
  // SHARED ENVIRONMENT DATA
  // =====================================================

  const [sensorData, setSensorData] = useState({
  ultrasonic: null,
  gas: null,
  temperature: null,
  humidity: null,
});

  const [sensorConnected, setSensorConnected] = useState(false);
  const [lastSensorUpdate, setLastSensorUpdate] = useState(null);

  const [hazards, setHazards] = useState([]);
  const [obstacles, setObstacles] = useState([]);
  const [addingObstacle, setAddingObstacle] = useState(false);
  const [selectedObstacleDistance, setSelectedObstacleDistance] =
    useState(null);

  // =====================================================
  // FETCH SHARED ENVIRONMENT
  // =====================================================

  const fetchEnvironmentMap = useCallback(async () => {
    if (!projectId) return;

    try {
      const res = await axios.get(`${API}/sensors/map/${projectId}`);

      if (!res.data?.success) return;

      if (Array.isArray(res.data.grid)) {
        setCurrentGrid(res.data.grid);
      }

      if (Array.isArray(res.data.hazards)) {
        setHazards(res.data.hazards);
      }

      if (Array.isArray(res.data.obstacles)) {
        setObstacles(res.data.obstacles);
      }

      if (res.data.sensorData) {
  setSensorData((previous) => ({
    ...previous,
    ...res.data.sensorData,
  }));
}

setCellSensorReadings(
  Array.isArray(res.data.cellSensorReadings)
    ? res.data.cellSensorReadings
    : []
);
      setSensorConnected(true);
      setLastSensorUpdate(new Date());
    } catch (error) {
      console.error("Environment map error:", error);
      setSensorConnected(false);
    }
  }, [projectId]);

  
  const [harpStatus, setHarpStatus] = useState({
    R1: { status: "UNKNOWN", failureReason: null },
    R2: { status: "UNKNOWN", failureReason: null },
  });

  const [harpLoading, setHarpLoading] = useState(false);
  const [harpError, setHarpError] = useState("");
  const [simulatingFailure, setSimulatingFailure] = useState(null);
  const [lastTakeoverResult, setLastTakeoverResult] = useState(null);

  // =====================================================
  // FETCH STATUS FOR ONE ROBOT
  // =====================================================

 const fetchRobotStatus = useCallback(
  async (robotId) => {
    try {
      const res = await axios.get(
        `${API}/robot/status?robotId=${robotId}`
      );

      if (!res.data?.success || !res.data.robotStatus) return;

      const status = res.data.robotStatus;

      // During return-home, use the live return-home position.
      // Otherwise, use the normal coverage position.
      const livePosition =
        status.returnHomeActive || status.returnedHome
          ? status.returnHomeCurrentPosition
          : status.coverageCurrentPosition;

      const validPosition =
        Array.isArray(livePosition) && livePosition.length === 2
          ? livePosition
          : null;

      updateRobot(robotId, {
        connected: Boolean(status.connected),
        status: status.connected
          ? "Connected"
          : status.mode === "Simulation"
          ? "Simulation"
          : "Disconnected",
        mode: status.mode || "Simulation",
        lastCommand: status.lastCommand || "STOP",

        // Update the position displayed on the map.
        ...(validPosition ? { position: validPosition } : {}),
      });
    } catch (error) {
      console.error(`${robotId} status error:`, error);

      updateRobot(robotId, {
        status: "Backend Offline",
        connected: false,
      });
    }
  },
  [updateRobot]
);

  
 const fetchHarpStatus = useCallback(async () => {
  try {
    const response = await axios.get(`${API}/harp/status`);
    const data = response.data;

    if (!data?.success || !data?.robots) {
      throw new Error("Invalid HARP status response");
    }

    setHarpStatus((previous) => {
      const updated = { ...previous };

      ROBOT_IDS.forEach((robotId) => {
        const robot = data.robots[robotId];

        if (robot) {
          updated[robotId] = {
            ...previous[robotId],
            ...robot,
            status: String(
  robot.state ?? robot.status ?? previous[robotId].status
).toUpperCase(),
            failureReason:
              robot.failureReason ?? robot.reason ?? null,
          };
        }
      });

      return updated;
    });

    setHarpError("");
  } catch (error) {
    setHarpError(
      error.response?.data?.message ||
        "Unable to retrieve HARP status"
    );
  }
}, []);


const simulateHarpFailure = async (robotId) => {
  if (simulatingFailure) return;

  const reason = "Simulated failure from website";

  setSimulatingFailure(robotId);
  setHarpError("");
  setLastTakeoverResult(null);

  try {
    const response = await axios.post(`${API}/harp/failure`, {
      robotId,
      reason,
    });

    if (!response.data?.success) {
      throw new Error(
        response.data?.message ||
          "Failure simulation was unsuccessful"
      );
    }

    const result =
      response.data.result ||
      response.data.takeover ||
      response.data;

    setLastTakeoverResult({
      failedRobotId: result.failedRobotId || robotId,
      survivorId:
        result.survivorId ||
        (robotId === "R1" ? "R2" : "R1"),
      takeoverStarted: result.takeoverStarted ?? null,
      remainingCells: result.remainingCells ?? null,
      queuedCells: result.queuedCells ?? null,
      reason: result.reason || reason,
      takeoverError: result.takeoverError || null,
    });

    await fetchHarpStatus();
    await Promise.all(
      ROBOT_IDS.map((id) => fetchCoverageStatus(id))
    );
  } catch (error) {
    console.error("HARP failure simulation error:", error);

    setHarpError(
      error.response?.data?.message ||
        error.message ||
        "Unable to simulate HARP failure"
    );
  } finally {
    setSimulatingFailure(null);
  }
};

  // =====================================================
  // FETCH COVERAGE STATUS FOR ONE ROBOT
  // =====================================================

  const fetchCoverageStatus = useCallback(
    async (robotId) => {
      try {
        const res = await axios.get(
          `${API}/robot/coverage-status?robotId=${robotId}`
        );

        if (!res.data?.success) return;

        const data = res.data;

        const updates = {
          coverageRunning: data.coverageRunning || false,
          coveragePaused: data.coveragePaused || false,
          coverageWaitingForReplan:
            data.coverageWaitingForReplan || false,
          coverageProgress: data.coverageProgress || 0,
          coverageVisited: data.coverageVisited || [],
          coverageComplete: data.complete || false,
        };

        // An empty backend path should not erase a newly generated path
        // before it has been sent to the backend.
        if (
          Array.isArray(data.coveragePath) &&
          data.coveragePath.length > 0
        ) {
          updates.coveragePath = data.coveragePath;
        }

        updateRobot(robotId, updates);
      } catch (error) {
        console.error(`${robotId} coverage status error:`, error);
      }
    },
    [updateRobot]
  );

  // =====================================================
  // POLLING
  // =====================================================

  useEffect(() => {
    if (!projectId) return;

    fetchEnvironmentMap();

    const environmentInterval = setInterval(
      fetchEnvironmentMap,
      2000
    );

    return () => clearInterval(environmentInterval);
  }, [projectId, fetchEnvironmentMap]);

  useEffect(() => {
  ROBOT_IDS.forEach((robotId) => {
    fetchRobotStatus(robotId);
    fetchCoverageStatus(robotId);
  });

  // Update robot positions frequently for visible movement.
  const positionInterval = setInterval(() => {
    ROBOT_IDS.forEach((robotId) => {
      fetchRobotStatus(robotId);
    });
  }, 500);

  // Coverage information does not need to be fetched as frequently.
  const coverageInterval = setInterval(() => {
    ROBOT_IDS.forEach((robotId) => {
      fetchCoverageStatus(robotId);
    });
  }, 2000);

  return () => {
    clearInterval(positionInterval);
    clearInterval(coverageInterval);
  };
}, [fetchRobotStatus, fetchCoverageStatus]);

  
  useEffect(() => {
  fetchHarpStatus();

  const interval = setInterval(fetchHarpStatus, 2000);

  return () => clearInterval(interval);
}, [fetchHarpStatus]);

  // =====================================================
  // CONNECT ONE ROBOT
  // =====================================================

  const connectRobot = async (robotId) => {
    updateRobot(robotId, { connecting: true });

    try {
      const res = await axios.get(
        `${API}/robot/connect?robotId=${robotId}`
      );

      const status = res.data.robotStatus;

      if (status) {
        updateRobot(robotId, {
          connected: Boolean(status.connected),
          status: status.connected
            ? "Connected"
            : status.mode === "Simulation"
            ? "Simulation"
            : "Disconnected",
          mode: status.mode || "Simulation",
          lastCommand: status.lastCommand || "STOP",
        });
      }

      alert(`${robotId}: ${res.data.message || "Connection request completed."}`);
    } catch (error) {
      console.error(`${robotId} connection error:`, error);

      updateRobot(robotId, {
        connected: false,
        status: "Disconnected",
      });

      alert(`Failed to connect ${robotId}. Check its IP and backend.`);
    } finally {
      updateRobot(robotId, { connecting: false });
    }
  };

  // =====================================================
  // MANUAL COMMAND FOR ONE ROBOT
  // =====================================================

  const sendRobotCommand = async (robotId, command) => {
    if (robots[robotId].commandLoading) return;

    updateRobot(robotId, { commandLoading: true });

    try {
      const res = await axios.post(`${API}/robot/send-command`, {
        robotId,
        command,
        projectId,
      });

      const status = res.data.robotStatus;

      updateRobot(robotId, {
        lastCommand: command,
        connected: Boolean(status?.connected),
        status: res.data.simulation
          ? "Simulation"
          : status?.connected
          ? "Connected"
          : "Disconnected",
        mode: status?.mode || (res.data.simulation ? "Simulation" : ""),
      });
    } catch (error) {
      console.error(`${robotId} command error:`, error);

      updateRobot(robotId, {
        status: "Disconnected",
        connected: false,
      });

      alert(`Failed to send ${command} to ${robotId}.`);
    } finally {
      updateRobot(robotId, { commandLoading: false });
    }
  };

  // =====================================================
  // SAVE POSITION FOR ONE ROBOT
  // =====================================================

  const saveRobotPosition = async (robotId, position) => {
    try {
      const res = await axios.post(`${API}/robot/position`, {
        projectId,
        robotId,
        robotPosition: position,
      });

      if (!res.data?.success) {
        alert(res.data?.message || "Failed to save robot position.");
        return false;
      }

      updateRobot(robotId, {
        position: res.data.robotPosition || position,
      });

      return true;
    } catch (error) {
      console.error("Save robot position error:", error);

      alert(
        error.response?.data?.message ||
          "Failed to save robot position."
      );

      return false;
    }
  };

  // =====================================================
  // MAP CLICK / ROBOT POSITION
  // =====================================================

  const handleRobotClick = async (i, j) => {
    if (currentGrid[i]?.[j] === 1) return;

    const saved = await saveRobotPosition(activeRobotId, [i, j]);

    if (saved) {
      setCoordinateMode(false);
    }
  };

  const handleRescueClick = (i, j) => {
    if (currentGrid[i]?.[j] === 1) return;

    if (!pointA) {
      setPointA([i, j]);
      return;
    }

    if (!pointB) {
      setPointB([i, j]);
      return;
    }

    setPointA([i, j]);
    setPointB(null);
    setRescuePath([]);
    setVisited([]);
    setExplanation("");
  };

  const handleCellClick = async (i, j) => {
    if (currentGrid[i]?.[j] === 1) return;

    const position = robots[activeRobotId].position;

    if (addingObstacle) {
      if (!position) {
        alert(`Set ${activeRobotId}'s position first.`);
        return;
      }

      if (position[0] === i && position[1] === j) {
        alert("Cannot place an obstacle on the selected robot.");
        return;
      }

      if (obstacles.some((o) => o[0] === i && o[1] === j)) {
        alert("This cell is already an obstacle.");
        return;
      }

      const distance = Math.hypot(
        i - position[0],
        j - position[1]
      );

      try {
        const res = await axios.post(`${API}/sensors/obstacle`, {
          projectId,
          robotId: activeRobotId,
          obstacle: [i, j],
          distance,
        });

        if (res.data.grid) setCurrentGrid(res.data.grid);

        if (Array.isArray(res.data.obstacles)) {
          setObstacles(res.data.obstacles);
        } else {
          setObstacles((previous) => [...previous, [i, j]]);
        }

        setSelectedObstacleDistance(distance);
        setAddingObstacle(false);
      } catch (error) {
        console.error("Failed to save test obstacle:", error);

        alert(
          error.response?.data?.message ||
            "Failed to save test obstacle."
        );
      }

      return;
    }

    if (coordinateMode) {
      await handleRobotClick(i, j);
      return;
    }

    if (operationMode === "rescue") {
      handleRescueClick(i, j);
    }
  };

  // =====================================================
  // SET POSITION USING REAL-WORLD COORDINATES
  // =====================================================

  const setRobotFromCoordinates = async () => {
    if (
      areaLength === "" ||
      areaWidth === "" ||
      leftDistance === "" ||
      frontDistance === ""
    ) {
      alert("Enter area length, width, distance from left and distance from front.");
      return;
    }

    if (!currentGrid.length || !currentGrid[0]?.length) {
      alert("Grid is not available.");
      return;
    }

    const x = Number(leftDistance);
    const y = Number(frontDistance);
    const width = Number(areaWidth);
    const length = Number(areaLength);

    if (![x, y, width, length].every(Number.isFinite)) {
      alert("Please enter valid numeric values.");
      return;
    }

    if (width <= 0 || length <= 0) {
      alert("Area length and width must be greater than zero.");
      return;
    }

    if (x < 0 || y < 0 || x > width || y > length) {
      alert("Robot coordinates are outside the defined area.");
      return;
    }

    const rows = currentGrid.length;
    const cols = currentGrid[0].length;

    const col = Math.min(Math.floor((x / width) * cols), cols - 1);
    const row = Math.min(Math.floor((y / length) * rows), rows - 1);

    if (currentGrid[row][col] === 1) {
      alert("The calculated robot position is on an obstacle.");
      return;
    }

    const saved = await saveRobotPosition(activeRobotId, [row, col]);

    if (saved) {
      setCoordinateMode(false);
    }
  };

  // =====================================================
  // GENERATE COVERAGE PATH FOR ONE ROBOT
  // R1: LEFT HALF; R2: RIGHT HALF
  // =====================================================

  const generateCoveragePath = async (robotId) => {
    const position = robots[robotId].position;

    if (!position) {
      alert(`Set ${robotId}'s position first.`);
      return;
    }

    if (robots[robotId].coverageRunning) {
      alert(`Stop ${robotId}'s coverage before generating a new path.`);
      return;
    }

    try {
      updateRobot(robotId, { loadingPath: true });

      const rows = currentGrid.length;
      const cols = currentGrid[0]?.length || 0;

      if (!rows || !cols) {
        throw new Error("Grid is not available.");
      }

      // Keep each robot in a distinct half of the map.
      const splitColumn = Math.ceil(cols / 2);

      const coverageGrid = currentGrid.map((row, rowIndex) =>
        row.map((cell, colIndex) => {
          const outsideRobotArea =
            robotId === "R1"
              ? colIndex >= splitColumn
              : colIndex < splitColumn;

          const isRobotStart =
            rowIndex === position[0] &&
            colIndex === position[1];

          // Do not mask the starting cell. If the robot is in
          // the other robot's half, report this instead of
          // silently generating an invalid path.
          return outsideRobotArea && !isRobotStart ? 1 : cell;
        })
      );

      const startIsInAssignedArea =
        robotId === "R1"
          ? position[1] < splitColumn
          : position[1] >= splitColumn;

      if (!startIsInAssignedArea) {
        throw new Error(
          `${robotId} must start in its assigned ${
            robotId === "R1" ? "left" : "right"
          } half of the map.`
        );
      }

      const res = await axios.post(`${API}/coverage/generate`, {
         robotId,
        grid: coverageGrid,
        start: position,
      });

      const path = res.data.coveragePath || res.data.path || [];

      if (!res.data.success || path.length === 0) {
        throw new Error(
          res.data.message || `No coverage path was generated for ${robotId}.`
        );
      }

      updateRobot(robotId, {
        coveragePath: path,
        coverageVisited: [],
        coverageProgress: 0,
        coverageComplete: false,
        coveragePaused: false,
        coverageWaitingForReplan: false,
      });
    } catch (error) {
      console.error(`${robotId} coverage generation error:`, error);

      alert(
        error.response?.data?.message ||
          error.message ||
          `Coverage path generation failed for ${robotId}.`
      );
    } finally {
      updateRobot(robotId, { loadingPath: false });
    }
  };

  // =====================================================
  // START / RESUME / RESTART COVERAGE
  // =====================================================

  const startCoverage = async (robotId, action = "start") => {
    const robot = robots[robotId];

    if (!robot.coveragePath.length) {
      alert(`Generate ${robotId}'s coverage path first.`);
      return;
    }

    if (
  robot.coverageRunning &&
  !robot.coverageWaitingForReplan
) {
  return;
}

    if (!["start", "resume", "restart"].includes(action)) {
      console.error("Invalid coverage action:", action);
      return;
    }

    try {
      updateRobot(robotId, {
        coverageRunning: true,
        coveragePaused: false,
        coverageWaitingForReplan: false,
        coverageComplete: false,
      });

      let pathToSend = robot.coveragePath;

      if (action === "resume" && robot.coverageVisited.length > 0) {
        const lastVisited = robot.coverageVisited[
          robot.coverageVisited.length - 1
        ];

        const lastIndex = robot.coveragePath.findLastIndex(
          (cell) =>
            Number(cell[0]) === Number(lastVisited[0]) &&
            Number(cell[1]) === Number(lastVisited[1])
        );

        if (lastIndex !== -1) {
          pathToSend = robot.coveragePath.slice(lastIndex + 1);
        }
      }

      if (action === "restart") {
        pathToSend = robot.coveragePath;
      }

      if (!pathToSend.length) {
        updateRobot(robotId, {
          coverageProgress: 100,
          coverageComplete: true,
          coverageRunning: false,
          coveragePaused: false,
        });
        return;
      }

      const res = await axios.post(`${API}/robot/send-coverage`, {
        robotId,
        projectId,
        path: pathToSend,
        start: robot.position || pathToSend[0],
        action,
      });

      if (!res.data?.success) {
        throw new Error(res.data?.message || "Coverage execution failed.");
      }

      const data = res.data;

      const updates = {
        coverageRunning: data.coverageRunning ?? true,
        coveragePaused: data.coveragePaused ?? false,
        coverageWaitingForReplan:
          data.coverageWaitingForReplan ?? false,
        coverageProgress: data.coverageProgress ?? 0,
      };

      if (Array.isArray(data.coverageVisited)) {
        updates.coverageVisited = data.coverageVisited;
      }

      if (Array.isArray(data.coveragePath) && data.coveragePath.length) {
        updates.coveragePath = data.coveragePath;
      }

      updateRobot(robotId, updates);
    } catch (error) {
      console.error(`${robotId} coverage execution error:`, error);

      updateRobot(robotId, {
        coverageRunning: false,
        coveragePaused: true,
      });

      await sendRobotCommand(robotId, "STOP");

      alert(
        error.response?.data?.message ||
          error.message ||
          `Failed to start ${robotId}'s coverage.`
      );
    }
  };

  // =====================================================
  // STOP / PAUSE COVERAGE
  // =====================================================

  const stopCoverage = async (robotId) => {
    if (!robots[robotId].coverageRunning) return;

    try {
      await axios.post(`${API}/robot/stop-coverage`, {
        robotId,
      });

      updateRobot(robotId, {
        coverageRunning: false,
        coveragePaused: true,
      });
    } catch (error) {
      console.error(`${robotId} stop coverage error:`, error);

      updateRobot(robotId, {
        coverageRunning: false,
        coveragePaused: true,
      });
    }
  };

  // =====================================================
  // RESET COVERAGE
  // =====================================================

  const resetCoverage = async (robotId) => {
    if (robots[robotId].coverageRunning) return;

    try {
      await axios.post(`${API}/robot/reset-coverage`, {
        robotId,
      });

      updateRobot(robotId, {
        coveragePath: [],
        coverageVisited: [],
        coverageProgress: 0,
        coverageRunning: false,
        coveragePaused: false,
        coverageWaitingForReplan: false,
        coverageComplete: false,
      });
    } catch (error) {
      console.error(`${robotId} reset coverage error:`, error);
      alert(`Failed to reset ${robotId}'s coverage.`);
    }
  };

  // =====================================================
  // RESCUE PATH — KEPT SEPARATE FROM ROBOT COVERAGE
  // =====================================================

  const generateRescuePath = async () => {
    if (!pointA || !pointB) {
      alert("Select Point A and Point B first.");
      return;
    }

    try {
      setLoading(true);
      setExplanation("");

      const res = await axios.post(`${API}/path/get-path`, {
        projectId,
        start: pointA,
        end: pointB,
      });

      setRescuePath(res.data.path || []);
      setVisited(res.data.visited || []);
      setExplanation(res.data.explanation || "");
    } catch (error) {
      console.error("Rescue path error:", error);

      alert(
        error.response?.data?.message ||
          "Rescue path generation failed."
      );
    } finally {
      setLoading(false);
    }
  };

  const resetRescue = () => {
    setPointA(null);
    setPointB(null);
    setRescuePath([]);
    setVisited([]);
    setExplanation("");
  };

  // =====================================================
  // TEST HAZARD
  // =====================================================

 const addTestHazard = (severity = "HIGH") => {
  const position = robots[activeRobotId].position;

  if (!position) {
    alert(`Set ${activeRobotId}'s position first.`);
    return;
  }

  setTestHazards((previous) => [
    ...previous,
    {
      id: Date.now(),
      position: [...position],
      type: "GAS",
      value: severity === "CRITICAL" ? "850 ppm" : "420 ppm",
      severity,
      description: "Test gas hazard generated manually.",
      status: "ACTIVE",
    },
  ]);
};

  // =====================================================
  // MAP GUARD
  // =====================================================

  if (!currentGrid.length || !currentGrid[0]?.length) {
    return (
      <div className="p-10">
        <h2 className="text-2xl font-bold">No map found</h2>
      </div>
    );
  }
  const displayedHazards = [...hazards, ...testHazards];

  // =====================================================
  // UI
  // =====================================================

  return (
    <div className="min-h-screen bg-slate-100">
      <header className="bg-slate-950 text-white px-6 py-4">
        <div className="flex flex-col md:flex-row md:justify-between md:items-center gap-4">
          <div>
            <h1 className="text-xl font-bold text-cyan-400">
              SwarmPath Editor
            </h1>
            <p className="text-sm text-slate-400">{projectName}</p>
          </div>

          <div className="flex gap-3">
            <button
              onClick={() => {
                setOperationMode("coverage");
                setCoordinateMode(false);
              }}
              className={`px-4 py-2 rounded ${
                operationMode === "coverage"
                  ? "bg-cyan-500"
                  : "bg-slate-700"
              }`}
            >
              Coverage
            </button>

            <button
              onClick={() => {
                setOperationMode("rescue");
                setCoordinateMode(false);
                setAddingObstacle(false);
              }}
              className={`px-4 py-2 rounded ${
                operationMode === "rescue"
                  ? "bg-red-500"
                  : "bg-slate-700"
              }`}
            >
              Rescue Mode
            </button>
          </div>
        </div>
      </header>

      <main className="p-6">
        <div className="grid lg:grid-cols-4 gap-6">
          {/* CONTROL PANEL */}
          <aside className="lg:col-span-1">
            <div className="bg-white rounded-2xl shadow-lg p-5">
              <h2 className="text-xl font-bold text-slate-800 mb-5">
                Environment
              </h2>

              {/* TWO ROBOT CONNECTION PANELS */}
              <div className="space-y-4 mb-6">
                {ROBOT_IDS.map((robotId) => {
                  const robot = robots[robotId];

                  return (
                    <div
                      key={robotId}
                      className={`rounded-xl p-4 border-2 ${
                        activeRobotId === robotId
                          ? "border-cyan-500 bg-slate-950"
                          : "border-slate-200 bg-slate-900"
                      }`}
                    >
                      <div className="flex justify-between items-center gap-2 mb-3">
                        <h3 className="text-white font-bold">
                          Robot {robotId}
                        </h3>

                        <span
                          className={`text-xs ${
                            robot.connected
                              ? "text-green-400"
                              : robot.status === "Simulation"
                              ? "text-yellow-400"
                              : "text-slate-400"
                          }`}
                        >
                          {robot.status}
                        </span>
                      </div>

                      <p className="text-xs text-slate-400 mb-3">
                        Mode:{" "}
                        <span className="text-cyan-400">
                          {robot.mode}
                        </span>
                      </p>

                      <p className="text-xs text-slate-300 mb-3">
                        Position:{" "}
                        {robot.position
                          ? `(${robot.position[0]}, ${robot.position[1]})`
                          : "Not set"}
                      </p>

                      <button
                        onClick={() => connectRobot(robotId)}
                        disabled={robot.connecting}
                        className="w-full bg-cyan-500 hover:bg-cyan-600 disabled:bg-slate-600 text-white py-2 rounded-lg text-sm mb-2"
                      >
                        {robot.connecting
                          ? "Connecting..."
                          : `Connect ${robotId}`}
                      </button>

                      <button
                        onClick={() => setActiveRobotId(robotId)}
                        className={`w-full py-2 rounded-lg text-sm ${
                          activeRobotId === robotId
                            ? "bg-purple-500 text-white"
                            : "bg-slate-700 text-slate-200"
                        }`}
                      >
                        {activeRobotId === robotId
                          ? "Selected Robot"
                          : `Select ${robotId}`}
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* PROJECT ID */}
              <div className="bg-slate-100 rounded-lg p-3 mb-5">
                <p className="text-xs text-slate-500">Project ID</p>
                <p className="text-xs font-mono text-slate-700 break-all">
                  {projectId || "Not available"}
                </p>
              </div>

              {/* AREA DIMENSIONS */}
              <h3 className="font-bold text-slate-800 mb-3">
                Real-World Area
              </h3>

              <label className="block text-sm font-semibold text-slate-700 mb-1">
                Actual Area Length (m)
              </label>
              <input
                type="number"
                min="0"
                step="0.1"
                value={areaLength}
                onChange={(e) => setAreaLength(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 mb-4 text-slate-800 bg-white"
              />

              <label className="block text-sm font-semibold text-slate-700 mb-1">
                Actual Area Width (m)
              </label>
              <input
                type="number"
                min="0"
                step="0.1"
                value={areaWidth}
                onChange={(e) => setAreaWidth(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 mb-5 text-slate-800 bg-white"
              />

              <hr className="mb-5" />

              {/* POSITION FOR SELECTED ROBOT */}
              <h3 className="font-bold text-slate-800 mb-3">
                Position — {activeRobotId}
              </h3>

              <button
                onClick={() => {
                  setCoordinateMode((previous) => !previous);
                  setOperationMode("coverage");
                  setAddingObstacle(false);
                }}
                className="w-full bg-purple-500 hover:bg-purple-600 text-white py-2 rounded-lg mb-4"
              >
                {coordinateMode
                  ? `Click Map to Place ${activeRobotId}`
                  : `Place ${activeRobotId} on Map`}
              </button>

              <div className="mb-3">
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  Distance from LEFT (m)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  value={leftDistance}
                  onChange={(e) => setLeftDistance(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-slate-800 bg-white"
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
                  value={frontDistance}
                  onChange={(e) => setFrontDistance(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-slate-800 bg-white"
                />
              </div>

              <div className="mb-3">
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  Distance from RIGHT (m) — optional
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  value={rightDistance}
                  onChange={(e) => setRightDistance(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-slate-800 bg-white"
                />
              </div>

              <div className="mb-4">
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  Distance from BACK (m) — optional
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  value={backDistance}
                  onChange={(e) => setBackDistance(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-slate-800 bg-white"
                />
              </div>

              <button
                onClick={setRobotFromCoordinates}
                className="w-full bg-cyan-500 hover:bg-cyan-600 text-white py-2 rounded-lg"
              >
                Set {activeRobotId} Position
              </button>

              {/* MANUAL CONTROL */}
              <div className="mt-6 border-t pt-5">
                <h3 className="font-bold mb-3 text-slate-800">
                  Manual Control — {activeRobotId}
                </h3>

                <div className="grid grid-cols-3 gap-2">
                  <div />

                  <button
                    onClick={() =>
                      sendRobotCommand(activeRobotId, "FORWARD")
                    }
                    disabled={activeRobot.commandLoading}
                    className="bg-blue-500 hover:bg-blue-600 disabled:bg-slate-300 text-white py-2 rounded-lg"
                  >
                    ↑
                  </button>

                  <div />

                  <button
                    onClick={() =>
                      sendRobotCommand(activeRobotId, "LEFT")
                    }
                    disabled={activeRobot.commandLoading}
                    className="bg-blue-500 hover:bg-blue-600 disabled:bg-slate-300 text-white py-2 rounded-lg"
                  >
                    ←
                  </button>

                  <button
                    onClick={() =>
                      sendRobotCommand(activeRobotId, "STOP")
                    }
                    className="bg-red-500 hover:bg-red-600 text-white py-2 rounded-lg"
                  >
                    STOP
                  </button>

                  <button
                    onClick={() =>
                      sendRobotCommand(activeRobotId, "RIGHT")
                    }
                    disabled={activeRobot.commandLoading}
                    className="bg-blue-500 hover:bg-blue-600 disabled:bg-slate-300 text-white py-2 rounded-lg"
                  >
                    →
                  </button>

                  <div />

                  <button
                    onClick={() =>
                      sendRobotCommand(activeRobotId, "BACKWARD")
                    }
                    disabled={activeRobot.commandLoading}
                    className="bg-blue-500 hover:bg-blue-600 disabled:bg-slate-300 text-white py-2 rounded-lg"
                  >
                    ↓
                  </button>

                  <div />
                </div>

                <p className="text-xs text-slate-500 mt-3 text-center">
                  Last command:{" "}
                  <span className="font-bold">
                    {activeRobot.lastCommand}
                  </span>
                </p>
              </div>

              {/* COVERAGE CONTROLS */}
              {operationMode === "coverage" && (
                <div className="mt-6 border-t pt-5">
                  <h3 className="font-bold mb-3 text-slate-800">
                    Autonomous Coverage
                  </h3>

                  <p className="text-sm text-slate-500 mb-4">
                    R1 covers the left half; R2 covers the right half.
                    Each robot maintains its own path and progress.
                  </p>

                  {ROBOT_IDS.map((robotId) => {
                    const robot = robots[robotId];

                    return (
                      <div
                        key={robotId}
                        className="border border-slate-200 rounded-xl p-3 mb-4"
                      >
                        <h4 className="font-bold text-slate-800 mb-2">
                          {robotId} Coverage
                        </h4>

                        <p className="text-sm text-slate-600 mb-2">
                          Position:{" "}
                          {robot.position
                            ? `(${robot.position[0]}, ${robot.position[1]})`
                            : "Not set"}
                        </p>

                        <button
                          onClick={() => generateCoveragePath(robotId)}
                          disabled={
                            !robot.position ||
                            robot.coverageRunning ||
                            robot.loadingPath
                          }
                          className="w-full bg-cyan-500 hover:bg-cyan-600 disabled:bg-slate-300 text-white py-2 rounded-lg mb-2"
                        >
                          {robot.loadingPath
                            ? "Generating..."
                            : "Generate Path"}
                        </button>

                        {!robot.coverageRunning &&
                          !robot.coveragePaused &&
                          !robot.coverageComplete && (
                            <button
                              onClick={() => startCoverage(robotId, "start")}
                              disabled={!robot.coveragePath.length}
                              className="w-full bg-green-500 hover:bg-green-600 disabled:bg-slate-300 text-white py-2 rounded-lg mb-2"
                            >
                              Start Coverage
                            </button>
                          )}

                        {robot.coverageRunning && (
                          <button
                            onClick={() => stopCoverage(robotId)}
                            className="w-full bg-red-500 hover:bg-red-600 text-white py-2 rounded-lg mb-2"
                          >
                            Stop Coverage
                          </button>
                        )}

                        {robot.coveragePaused &&
                          !robot.coverageComplete && (
                            <button
                              onClick={() =>
                                startCoverage(robotId, "resume")
                              }
                              disabled={!robot.coveragePath.length}
                              className="w-full bg-green-500 hover:bg-green-600 disabled:bg-slate-300 text-white py-2 rounded-lg mb-2"
                            >
                              Resume Coverage
                            </button>
                          )}

                        <button
                          onClick={() =>
                            startCoverage(robotId, "restart")
                          }
                          disabled={
                            !robot.coveragePath.length ||
                            robot.coverageRunning
                          }
                          className="w-full bg-blue-500 hover:bg-blue-600 disabled:bg-slate-300 text-white py-2 rounded-lg mb-2"
                        >
                          Restart Coverage
                        </button>

                        <button
                          onClick={() => resetCoverage(robotId)}
                          disabled={robot.coverageRunning}
                          className="w-full bg-slate-700 hover:bg-slate-800 disabled:bg-slate-300 text-white py-2 rounded-lg mb-3"
                        >
                          Reset Coverage
                        </button>

                        {(robot.coveragePath.length > 0 ||
                          robot.coverageRunning ||
                          robot.coveragePaused ||
                          robot.coverageComplete) && (
                          <>
                            <div className="flex justify-between text-sm mb-1">
                              <span className="font-semibold text-slate-700">
                                Progress
                              </span>
                              <span className="font-bold text-cyan-600">
                                {robot.coverageProgress}%
                              </span>
                            </div>

                            <div className="w-full h-3 bg-slate-200 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-cyan-500 transition-all"
                                style={{
                                  width: `${robot.coverageProgress}%`,
                                }}
                              />
                            </div>

                            <p className="text-xs text-slate-500 mt-2">
                              Visited cells: {robot.coverageVisited.length}
                              {" / "}
                              {robot.coveragePath.length}
                            </p>
                          </>
                        )}

                        {robot.coverageWaitingForReplan && (
                          <p className="text-sm text-orange-700 bg-orange-50 rounded-lg p-3 mt-3">
                            Obstacle detected. Waiting for an adaptive path.
                          </p>
                        )}

                        {robot.coveragePaused &&
                          !robot.coverageComplete && (
                            <p className="text-sm text-orange-700 mt-3">
                              Coverage paused.
                            </p>
                          )}

                        {robot.coverageComplete && (
                          <p className="text-sm text-green-700 mt-3">
                            Coverage completed.
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* RESCUE CONTROLS */}
              {operationMode === "rescue" && (
                <div className="mt-6 border-t pt-5">
                  <h3 className="font-bold mb-3 text-slate-800">
                    Rescue Operation
                  </h3>

                  <p className="text-sm text-slate-600 mb-3">
                    Click a free cell for Point A, then another for Point B.
                    Rescue mode is independent of robot coverage.
                  </p>

                  <div className="bg-slate-100 p-3 rounded-lg mb-3">
                    <p className="text-slate-700">
                      Point A:{" "}
                      {pointA ? `(${pointA[0]}, ${pointA[1]})` : "Not selected"}
                    </p>
                    <p className="text-slate-700">
                      Point B:{" "}
                      {pointB ? `(${pointB[0]}, ${pointB[1]})` : "Not selected"}
                    </p>
                  </div>

                  <button
                    onClick={generateRescuePath}
                    disabled={loading || !pointA || !pointB}
                    className="w-full bg-red-500 hover:bg-red-600 disabled:bg-slate-300 text-white py-2 rounded-lg mb-2"
                  >
                    {loading ? "Calculating..." : "Find Shortest Path"}
                  </button>

                  <button
                    onClick={resetRescue}
                    className="w-full bg-slate-700 hover:bg-slate-800 text-white py-2 rounded-lg"
                  >
                    Reset Rescue
                  </button>
                </div>
              )}

              {/* SHARED SENSOR DATA */}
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
                      {sensorConnected ? "Receiving" : "Waiting"}
                    </span>
                  </div>
                </div>

                                  {[
                    ["Ultrasonic", sensorData.ultrasonic, "cm"],
                    ["Gas", sensorData.gas, "ppm"],
                    ["Temperature", sensorData.temperature, "°C"],
                    ["Humidity", sensorData.humidity, "%"],
                  ].map(([label, value, unit]) => (
                    <div
                      key={label}
                      className="bg-slate-100 rounded-lg p-3 mb-2 flex justify-between"
                    >
                      <span className="text-sm font-semibold">{label}</span>
                      <span className="text-sm">
                        {value !== null && value !== undefined
                          ? `${value} ${unit}`
                          : "--"}
                      </span>
                    </div>
                  ))}

                {lastSensorUpdate && (
                  <p className="text-xs text-gray-400 text-center mb-4">
                    Last update: {lastSensorUpdate.toLocaleTimeString()}
                  </p>
                )}

                <p className="text-xs text-gray-500 mb-3">
                  Development / simulation controls
                </p>

                <button
                  onClick={() => {
                    if (!activeRobot.position) {
                      alert(`Set ${activeRobotId}'s position first.`);
                      return;
                    }

                    setAddingObstacle((previous) => !previous);
                    setSelectedObstacleDistance(null);
                  }}
                  className={`w-full ${
                    addingObstacle
                      ? "bg-red-500 hover:bg-red-600"
                      : "bg-orange-500 hover:bg-orange-600"
                  } text-white py-2 rounded-lg mb-2`}
                >
                  {addingObstacle
                    ? "Cancel Obstacle Placement"
                    : "+ Test Obstacle"}
                </button>

                {addingObstacle && (
                  <p className="text-xs text-orange-600 bg-orange-50 rounded-lg p-3 mb-2">
                    Click a free map cell to place an obstacle relative to{" "}
                    {activeRobotId}.
                  </p>
                )}

                {selectedObstacleDistance !== null && (
                  <div className="text-xs text-slate-600 bg-slate-100 rounded-lg p-3 mb-2">
                    Distance from {activeRobotId}:{" "}
                    {selectedObstacleDistance.toFixed(2)} cells
                  </div>
                )}

                <button
  onClick={() => addTestHazard("HIGH")}
  className="w-full bg-yellow-500 hover:bg-yellow-600 text-white py-2 rounded-lg mb-2 font-semibold"
>
  + Test High Hazard
</button>

<button
  onClick={() => addTestHazard("CRITICAL")}
  className="w-full bg-red-500 hover:bg-red-600 text-white py-2 rounded-lg mb-2 font-semibold"
>
  + Test Critical Hazard
</button>
              </div>
            </div>
          </aside>

          {/* MAP */}
          <section className="lg:col-span-3">
            <div className="bg-white rounded-2xl shadow-lg p-5">
              <div className="flex justify-between mb-4 gap-4">
                <div>
                  <h2 className="text-xl font-bold text-slate-800">
                    Environment Map
                  </h2>

                  <p className="text-sm text-gray-500">
                    {areaLength && areaWidth
                      ? `${areaLength}m × ${areaWidth}m`
                      : "Actual dimensions not defined"}
                  </p>

                  <p className="text-xs text-slate-500 mt-1">
                    R1: left half · R2: right half
                  </p>
                </div>

                <div className="text-right">
                  <p className="text-xs text-slate-400">Environment Sync</p>
                  <p
                    className={`text-sm font-semibold ${
                      sensorConnected ? "text-green-600" : "text-red-500"
                    }`}
                  >
                    {sensorConnected ? "LIVE" : "OFFLINE"}
                  </p>
                </div>
              </div>

              {/* GRID */}
              <div
                className="grid gap-[2px] bg-slate-300 p-2 rounded shadow-lg w-fit max-w-full mx-auto overflow-auto"
                style={{
                  gridTemplateColumns: `repeat(${currentGrid[0].length}, 24px)`,
                }}
              >
                {currentGrid.map((row, i) =>
                  row.map((cell, j) => {
                    const isR1 =
                      robots.R1.position?.[0] === i &&
                      robots.R1.position?.[1] === j;

                    const isR2 =
                      robots.R2.position?.[0] === i &&
                      robots.R2.position?.[1] === j;

                    const isA = pointA?.[0] === i && pointA?.[1] === j;
                    const isB = pointB?.[0] === i && pointB?.[1] === j;

                    const isRescuePath = rescuePath.some(
                      (p) => p[0] === i && p[1] === j
                    );

                    const isVisited = visited.some(
                      (v) => v[0] === i && v[1] === j
                    );

                    const isR1Visited = robots.R1.coverageVisited.some(
                      (v) => v[0] === i && v[1] === j
                    );

                    const isR2Visited = robots.R2.coverageVisited.some(
                      (v) => v[0] === i && v[1] === j
                    );

                    const obstacle = obstacles.find(
                      (o) => o[0] === i && o[1] === j
                    );

                    const cellHazards = displayedHazards.filter(
  (h) =>
    h.position?.[0] === i &&
    h.position?.[1] === j
);

// Give CRITICAL hazards priority if multiple hazards
// exist in the same cell.
const hazard =
  cellHazards.find(
    (h) => String(h.severity ?? "").toUpperCase() === "CRITICAL"
  ) ||
  cellHazards.find(
    (h) => String(h.severity ?? "").toUpperCase() === "HIGH"
  ) ||
  cellHazards[0];

                    const cellReadings = (cellSensorReadings || [])
                      .filter(
                        (reading) =>
                          Number(reading.row) === i &&
                          Number(reading.col) === j
                      )
                      .sort(
                        (a, b) =>
                          new Date(b.recordedAt).getTime() -
                          new Date(a.recordedAt).getTime()
                      );

                    const latestReading = cellReadings[0];

                    let backgroundColor = "white";

                    if (cell === 1) backgroundColor = "black";
                    else if (obstacle) backgroundColor = "#f97316";
                    else if (isR1) backgroundColor = "#a855f7";
                    else if (isR2) backgroundColor = "#0ea5e9";
                    else if (isA) backgroundColor = "#22c55e";
                    else if (isB) backgroundColor = "#ef4444";
                    else if (
  String(hazard?.severity ?? "").toUpperCase() === "CRITICAL"
) {
  backgroundColor = "#ef4444";
} else if (hazard) {
  backgroundColor = "#facc15";
}
                    else if (isRescuePath) backgroundColor = "#38bdf8";
                    else if (isR1Visited) backgroundColor = "#c4b5fd";
                    else if (isR2Visited) backgroundColor = "#7dd3fc";
                    else if (isVisited) backgroundColor = "#bae6fd";

                    
                    return (
                      <div
  key={`${i}-${j}`}
  onClick={() => handleCellClick(i, j)}
  onMouseEnter={(event) => {
    const rect = event.currentTarget.getBoundingClientRect();

    const tooltipWidth = 280;
    const tooltipHeight = 260;

    const left =
      rect.right + tooltipWidth + 12 > window.innerWidth
        ? Math.max(8, rect.left - tooltipWidth - 12)
        : Math.min(rect.right + 12, window.innerWidth - tooltipWidth - 8);

    const top = Math.max(
      8,
      Math.min(rect.top, window.innerHeight - tooltipHeight - 8)
    );

    setTooltipPosition({ top, left });

    setHoveredCell({
      row: i,
      col: j,
      hazard,
      obstacle,
      latestReading,
      readingCount: cellReadings.length,
    });
  }}
  onMouseLeave={() => setHoveredCell(null)}
  className="group w-6 h-6 flex items-center justify-center text-[13px] cursor-pointer relative"
                        style={{
                          backgroundColor,
                          border:
                            (isR1 || isR2) &&
                            activeRobotId === (isR1 ? "R1" : "R2")
                              ? "2px solid #f8fafc"
                              : "1px solid #e2e8f0",
                        }}
                      >
                        {isR1 && "🤖"}
                        {isR2 && "🤖"}
                        {isA && !isR1 && !isR2 && "A"}
                        {isB && !isR1 && !isR2 && "B"}
                        {hazard && !isR1 && !isR2 && "⚠️"}

                      </div>
                    );
                  })
                )}
                </div>

              {/* FLOATING CELL INFORMATION TOOLTIP */}
{hoveredCell && (
  <div
    className="fixed z-[9999] bg-slate-900 text-white text-xs p-4 rounded-xl shadow-2xl w-[280px] pointer-events-none border border-slate-600"
    style={{
      top: tooltipPosition.top,
      left: tooltipPosition.left,
    }}
  >
    <p className="font-bold text-cyan-300 mb-2">
      Cell ({hoveredCell.row}, {hoveredCell.col})
    </p>

    {hoveredCell.hazard && (
      <div className="mb-3 border-b border-slate-700 pb-2">
        <p className="font-bold text-yellow-400">
          {hoveredCell.hazard.type} HAZARD
        </p>
        <p>Value: {hoveredCell.hazard.value}</p>
        <p>Severity: {hoveredCell.hazard.severity}</p>
        <p className="text-slate-300 mt-1">
          {hoveredCell.hazard.description}
        </p>
      </div>
    )}

    {hoveredCell.obstacle && (
      <p className="text-orange-400 mb-2">
        Obstacle detected
      </p>
    )}

    <p className="font-bold text-cyan-300 mb-2">
      Sensor Readings
    </p>

    {hoveredCell.latestReading ? (
      <>
        <p>
          Ultrasonic: {hoveredCell.latestReading.ultrasonic ?? "N/A"} cm
        </p>
        <p>
          Gas: {hoveredCell.latestReading.gas ?? "N/A"}
          {hoveredCell.latestReading.gas != null ? " ppm" : ""}
        </p>
        <p>
          Temperature: {hoveredCell.latestReading.temperature ?? "N/A"}
          {hoveredCell.latestReading.temperature != null ? " °C" : ""}
        </p>
        <p>
          Humidity: {hoveredCell.latestReading.humidity ?? "N/A"}
          {hoveredCell.latestReading.humidity != null ? "%" : ""}
        </p>
        <p className="mt-2 text-slate-300">
          Robot: {hoveredCell.latestReading.robotId || "Unknown"}
        </p>
        <p className="text-slate-300">
          Recorded:{" "}
          {hoveredCell.latestReading.recordedAt
            ? new Date(hoveredCell.latestReading.recordedAt).toLocaleString()
            : "Unknown"}
        </p>

        {hoveredCell.readingCount > 1 && (
          <p className="mt-2 text-cyan-300">
            {hoveredCell.readingCount} readings recorded · showing latest
          </p>
        )}
      </>
    ) : (
      <p className="text-slate-400">
        No sensor readings recorded for this cell yet.
      </p>
    )}
  </div>
)}

              {/* LEGEND */}
              <div className="flex flex-wrap gap-5 mt-6 text-sm text-slate-700">
                <div>🟪 R1</div>
                <div>🟦 R2</div>
                <div>🟧 Obstacle</div>
                <div>🟨 High Hazard</div>
<div>🟥 Critical Hazard</div>
                <div>🟩 Point A</div>
                <div>🟥 Point B</div>
                <div>🩵 Rescue Path</div>
                <div>🟣 R1 Visited</div>
                <div>🔹 R2 Visited</div>
              </div>

              
{/* HARP SWARM MONITOR */}
<div className="mt-6 bg-slate-900 rounded-xl p-4">
  <div className="flex justify-between items-center mb-4">
    <div>
      <h3 className="text-lg font-bold text-cyan-400">
        HARP Swarm Monitor
      </h3>
      <p className="text-xs text-slate-400 mt-1">
        Robot-to-robot health monitoring
      </p>
    </div>

    <button
      onClick={fetchHarpStatus}
      className="bg-slate-700 hover:bg-slate-600 text-white text-sm px-3 py-2 rounded-lg"
    >
      Refresh
    </button>
  </div>

  {harpError && (
    <p className="text-sm text-red-300 bg-red-950 rounded-lg p-3 mb-3">
      {harpError}
    </p>
  )}

  {lastTakeoverResult && (
  <div className="rounded-lg border border-cyan-800 bg-slate-800 p-3 mb-3">
    <p className="font-bold text-cyan-300">
      Failure: {lastTakeoverResult.failedRobotId}
    </p>

    <p className="text-sm text-slate-200 mt-1">
      Surviving robot: {lastTakeoverResult.survivorId}
    </p>

    <p className="text-sm text-slate-200 mt-1">
      {lastTakeoverResult.takeoverStarted === true
        ? "Takeover started successfully."
        : lastTakeoverResult.takeoverStarted === false
        ? "Takeover has not started. Check the backend logs and queued targets."
        : "Failure recorded. The endpoint did not report whether takeover started."}
    </p>

    {lastTakeoverResult.remainingCells !== null && (
      <p className="text-xs text-slate-300 mt-2">
        Newly queued cells: {lastTakeoverResult.remainingCells}
      </p>
    )}

    {lastTakeoverResult.queuedCells !== null && (
      <p className="text-xs text-slate-300">
        Total queued cells: {lastTakeoverResult.queuedCells}
      </p>
    )}

    {lastTakeoverResult.takeoverError && (
      <p className="text-sm text-red-300 mt-2">
        Error: {lastTakeoverResult.takeoverError}
      </p>
    )}
  </div>
)}

  <div className="grid md:grid-cols-2 gap-3">
    {ROBOT_IDS.map((robotId) => {
      const harpRobot = harpStatus[robotId];
      const state = harpRobot?.status || harpRobot?.state || "UNKNOWN";

      const stateStyle =
        state === "ONLINE"
          ? "bg-green-900 text-green-300"
          : state === "FAILED"
          ? "bg-red-900 text-red-300"
          : state === "OFFLINE"
          ? "bg-orange-900 text-orange-300"
          : "bg-slate-700 text-slate-300";

      return (
        <div
          key={robotId}
          className="border border-slate-700 rounded-lg p-3"
        >
          <div className="flex justify-between items-center mb-3">
            <h4 className="font-bold text-white">{robotId}</h4>

            <span
              className={`text-xs font-bold px-2 py-1 rounded ${stateStyle}`}
            >
              {state}
            </span>
          </div>

          <p className="text-xs text-slate-400 mb-1">
            Last heartbeat
          </p>
          <p className="text-sm text-slate-200 mb-3">
            {harpRobot?.lastHeartbeat
              ? new Date(harpRobot.lastHeartbeat).toLocaleTimeString()
              : "No heartbeat received"}
          </p>

          {harpRobot?.failureReason && (
            <p className="text-xs text-red-300 mb-3 break-words">
              Reason: {harpRobot.failureReason}
            </p>
          )}

          <button
            onClick={() => simulateHarpFailure(robotId)}
            disabled={Boolean(simulatingFailure)}
            className="w-full bg-red-600 hover:bg-red-700 disabled:bg-slate-600 text-white text-sm py-2 rounded-lg"
          >
            {simulatingFailure === robotId
              ? "Reporting failure..."
              : `Simulate ${robotId} Failure`}
          </button>
        </div>
      );
    })}
  </div>

  <p className="text-xs text-slate-400 mt-3">
  Failure simulation requests the backend to record the failure
  and initiate survivor takeover. Physical shutdown and takeover
  depend on robot connectivity, the active coverage run, and a
  valid route.
</p>
</div>

              {/* ROBOT STATUS CARDS */}
              <div className="mt-6 grid md:grid-cols-2 gap-4">
                {ROBOT_IDS.map((robotId) => {
                  const robot = robots[robotId];

                  return (
                    <div
                      key={robotId}
                      className="bg-slate-950 rounded-xl p-4"
                    >
                      <h3 className="font-bold text-cyan-400 mb-3">
                        Robot {robotId}
                      </h3>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <p className="text-sm text-slate-400">Connection</p>
                          <p className="font-bold text-white">
                            {robot.status}
                          </p>
                        </div>

                        <div>
                          <p className="text-sm text-slate-400">Mode</p>
                          <p className="font-bold text-white">
                            {robot.mode}
                          </p>
                        </div>

                        <div>
                          <p className="text-sm text-slate-400">Position</p>
                          <p className="font-bold text-white">
                            {robot.position
                              ? `(${robot.position[0]}, ${robot.position[1]})`
                              : "--"}
                          </p>
                        </div>

                        <div>
                          <p className="text-sm text-slate-400">Last Command</p>
                          <p className="font-bold text-cyan-400">
                            {robot.lastCommand}
                          </p>
                        </div>
                      </div>

                      {robot.coverageRunning &&
                        !robot.coverageWaitingForReplan && (
                          <p className="text-sm text-cyan-300 mt-3">
                            Coverage running · {robot.coverageProgress}%
                          </p>
                        )}

                      {robot.coverageWaitingForReplan && (
                        <p className="text-sm text-orange-300 mt-3">
                          Stopped while waiting for an adaptive path.
                        </p>
                      )}

                      {robot.coverageComplete && (
                        <p className="text-sm text-green-300 mt-3">
                          Coverage completed.
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* SHARED ENVIRONMENT INFORMATION */}
              <div className="mt-6 grid md:grid-cols-2 gap-4">
                <div className="bg-orange-50 border border-orange-200 rounded-xl p-4">
                  <p className="text-sm text-orange-500">Obstacles</p>
                  <p className="text-lg font-bold text-orange-700">
                    {obstacles.length}
                  </p>
                </div>

                <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-4">
                  <p className="text-sm text-yellow-600">Hazards</p>
                  <p className="text-lg font-bold text-yellow-700">
                    {displayedHazards.length}
                  </p>
                </div>
              </div>

              {/* RESCUE AI ANALYSIS */}
              {operationMode === "rescue" && (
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
                      <p className="text-slate-500">
                        Find a rescue path to generate AI analysis.
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}

export default MapEditor;

