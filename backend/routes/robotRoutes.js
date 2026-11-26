const express = require("express");
const router = express.Router();

const {
  connectRobot,
  sendCommand,
  sendCoveragePath,
  stopCoverage,
  resetCoverage,
  getRobotStatus,
  reportMovement,
  updateRobotPosition,
  updateCoverageProgress,
  getCoverageStatus,
  reportCoverageCompleted,
  reportReturnHomeCompleted,
} = require("../controllers/robotController");

router.get("/connect", connectRobot);
router.get("/status", getRobotStatus);
router.get("/coverage-status", getCoverageStatus);

router.post("/send-command", sendCommand);
router.post("/send-coverage", sendCoveragePath);
router.post("/stop-coverage", stopCoverage);
router.post("/reset-coverage", resetCoverage);
router.post("/coverage-progress", updateCoverageProgress);
router.post("/movement", reportMovement);
router.post("/position", updateRobotPosition);

// Automatic return-home completion events
router.post("/coverage-completed", reportCoverageCompleted);
router.post("/return-home-completed", reportReturnHomeCompleted);

module.exports = router;