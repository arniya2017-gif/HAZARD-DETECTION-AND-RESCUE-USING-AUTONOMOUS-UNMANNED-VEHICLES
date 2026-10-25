
const express = require("express");
const router = express.Router();

const {
  receiveHeartbeat,
  reportFailure,
  reportOffline,
  getHarpStatus,
} = require("../controllers/harpController");

router.post("/heartbeat", receiveHeartbeat);
router.post("/failure", reportFailure);
router.post("/offline", reportOffline);
router.get("/status", getHarpStatus);

module.exports = router;