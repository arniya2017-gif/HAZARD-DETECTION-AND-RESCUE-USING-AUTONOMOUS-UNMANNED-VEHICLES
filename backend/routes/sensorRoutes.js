const express = require("express");

const router = express.Router();

const {
  receiveSensorData,
  getEnvironmentMap,
  reportObstacle
} = require("../controllers/sensorController");


// =====================================================
// SENSOR DATA
// =====================================================

router.post(
  "/data",
  receiveSensorData
);


// =====================================================
// ENVIRONMENT MAP
// =====================================================

router.get(
  "/map/:projectId",
  getEnvironmentMap
);


// =====================================================
// OBSTACLE DETECTION
// =====================================================

router.post(
  "/obstacle",
  reportObstacle
);


module.exports = router;