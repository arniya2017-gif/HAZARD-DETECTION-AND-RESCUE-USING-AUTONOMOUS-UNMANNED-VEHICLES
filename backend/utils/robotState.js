// =====================================================
// SHARED ROBOT STATE
// =====================================================

const robotStatus = {
  connected: false,
  mode: "Simulation",
  lastCommand: "STOP",

  // ===================================================
  // COVERAGE STATE
  // ===================================================

  coverageRunning: false,
  coveragePaused: false,
  coverageWaitingForReplan: false,
  coverageProgress: 0,

  // Full generated coverage movement path
  coveragePath: [],

  // Unique cells that have actually been covered
  coverageVisited: [],

  // Unique cells that need to be covered
  coverageTargets: [],

  // Current robot position
  coverageCurrentPosition: null,

  // Current index in the movement path
  coverageCurrentIndex: 0,

  // Number of unique cells that must be covered
  coverageTotalCells: 0,

  // Simulation timer
  coverageTimer: null,
};

module.exports = robotStatus;