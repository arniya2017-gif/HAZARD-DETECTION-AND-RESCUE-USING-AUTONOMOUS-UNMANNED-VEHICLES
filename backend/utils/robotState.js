
const createRobotState = () => ({
  connected: false,
  mode: "Simulation",
  lastCommand: "STOP",

  // Coverage state
  coverageRunning: false,
  coveragePaused: false,
  coverageWaitingForReplan: false,
  coverageProgress: 0,

  // Coverage paths and cells
  coveragePath: [],
  coverageVisited: [],
  coverageTargets: [],
  harpTakeoverTargets: [],
  coverageCurrentPosition: null,
  coverageCurrentIndex: 0,
  coverageTotalCells: 0,

  // Prevent callbacks from older runs
  coverageRunId: 0,

  // Independent simulation timer
  coverageTimer: null,
});

// Keep the original single-robot state temporarily.
// Existing controllers still depend on these fields.
const robotStatus = createRobotState();

// New independent states for the two robots.
robotStatus.robots = {
  R1: createRobotState(),
  R2: createRobotState(),
};

module.exports = robotStatus;