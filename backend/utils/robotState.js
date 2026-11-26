
const createRobotState = () => ({
  // =========================================
  // CONNECTION AND COMMAND STATUS
  // =========================================
  connected: false,
  mode: "Simulation",
  lastCommand: "STOP",

  // =========================================
  // COVERAGE STATE
  // =========================================
  coverageRunning: false,
  coveragePaused: false,
  coverageWaitingForReplan: false,

  coverageProgress: 0,
  coveragePath: [],
  coverageVisited: [],
  coverageTargets: [],
  harpTakeoverTargets: [],

  coverageCurrentPosition: null,
  coverageCurrentIndex: 0,
  coverageTotalCells: 0,
  coverageRunId: 0,
  coverageTimer: null,

  // =========================================
  // RETURN-HOME STATE
  // =========================================
  returnHomeActive: false,
  returnHomePath: [],
  returnHomeCurrentIndex: 0,
  returnHomeWaitingForReplan: false,

  // True only after the robot reaches its own
  // original starting cell.
  returnedHome: false,

  // Prevent duplicate completion handling.
  completionHandling: false,

  // Records whether the entire mission is complete.
  missionComplete: false,

  // Stores a reason if the home route cannot be found.
  returnHomeError: null,

  // Separate timer and run ID for return movement.
  returnHomeTimer: null,
  returnHomeRunId: 0,

  returnHomeCurrentPosition: null,
});

const robotStatus = createRobotState();

// Maintain completely independent state for R1 and R2.
robotStatus.robots = {
  R1: createRobotState(),
  R2: createRobotState(),
};

module.exports = robotStatus;
