
const axios = require("axios");
const robotController = require("./robotController");

const harpStatus = {
  R1: {
    robotId: "R1",
    state: "UNKNOWN",
    failureReason: null,
    lastHeartbeat: null,
    lastFailureAt: null,
    lastMessageType: null,
  },
  R2: {
    robotId: "R2",
    state: "UNKNOWN",
    failureReason: null,
    lastHeartbeat: null,
    lastFailureAt: null,
    lastMessageType: null,
  },
};

const validRobotId = (robotId) =>
  ["R1", "R2"].includes(robotId);

const triggerTakeover = async (robotId, reason) => {
  try {
    if (typeof robotController.handleHarpFailure !== "function") {
      throw new Error(
        "handleHarpFailure is not exported from robotController.js"
      );
    }

    return await robotController.handleHarpFailure(robotId, reason);
  } catch (error) {
    console.error("[HARP] Takeover trigger failed:", error.message);
    throw error;
  }
};

// POST /api/harp/heartbeat
const receiveHeartbeat = (req, res) => {
  const { robotId } = req.body;

  if (!validRobotId(robotId)) {
    return res.status(400).json({
      success: false,
      message: "robotId must be R1 or R2",
    });
  }

  harpStatus[robotId].state = "ONLINE";
  harpStatus[robotId].lastHeartbeat = new Date().toISOString();
  harpStatus[robotId].lastMessageType = "HEARTBEAT";
  harpStatus[robotId].failureReason = null;

  return res.status(200).json({
    success: true,
    message: `${robotId} heartbeat recorded`,
    robot: harpStatus[robotId],
  });
};

// POST /api/harp/failure
const reportFailure = async (req, res) => {
  const { robotId, reason } = req.body;

  if (!validRobotId(robotId)) {
    return res.status(400).json({
      success: false,
      message: "robotId must be R1 or R2",
    });
  }

  const failureReason =
    typeof reason === "string" && reason.trim()
      ? reason.trim()
      : "Failure reported by HARP";

  harpStatus[robotId].state = "FAILED";
  harpStatus[robotId].failureReason = failureReason;
  harpStatus[robotId].lastFailureAt = new Date().toISOString();
  harpStatus[robotId].lastMessageType = "FAILURE";

  console.log(`[HARP] ${robotId} failure reported: ${failureReason}`);

  try {
    const takeover = await triggerTakeover(robotId, failureReason);

    return res.status(200).json({
      success: true,
      message: `${robotId} failure recorded; takeover handling triggered`,
      robot: harpStatus[robotId],
      takeover,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failure recorded, but takeover handling failed",
      robot: harpStatus[robotId],
      error: error.message,
    });
  }
};

// POST /api/harp/offline
const reportOffline = async (req, res) => {
  const { robotId, reason } = req.body;

  if (!validRobotId(robotId)) {
    return res.status(400).json({
      success: false,
      message: "robotId must be R1 or R2",
    });
  }

  const failureReason =
    typeof reason === "string" && reason.trim()
      ? reason.trim()
      : "Heartbeat timeout";

  harpStatus[robotId].state = "OFFLINE";
  harpStatus[robotId].failureReason = failureReason;
  harpStatus[robotId].lastFailureAt = new Date().toISOString();
  harpStatus[robotId].lastMessageType = "OFFLINE";

  console.log(`[HARP] ${robotId} marked offline: ${failureReason}`);

  try {
    const takeover = await triggerTakeover(robotId, failureReason);

    return res.status(200).json({
      success: true,
      message: `${robotId} marked offline; takeover handling triggered`,
      robot: harpStatus[robotId],
      takeover,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Offline status recorded, but takeover handling failed",
      robot: harpStatus[robotId],
      error: error.message,
    });
  }
};

// GET /api/harp/status
const getHarpStatus = (req, res) => {
  return res.status(200).json({
    success: true,
    robots: harpStatus,
  });
};

module.exports = {
  receiveHeartbeat,
  reportFailure,
  reportOffline,
  getHarpStatus,
};