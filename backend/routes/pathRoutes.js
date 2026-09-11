const express = require("express");

const router = express.Router();

const {
  getPath,
  planRobotPath,
  multiAgentPath
} = require("../controllers/pathController");


// =====================================================
// SINGLE RESCUE PATH
// =====================================================

router.post(
  "/get-path",
  getPath
);


// =====================================================
// AUTOMATIC ROBOT PATH PLANNING
// =====================================================

router.post(
  "/plan",
  planRobotPath
);


// =====================================================
// MULTI-AGENT PATH
// =====================================================

router.post(
  "/multi-path",
  multiAgentPath
);


module.exports = router;