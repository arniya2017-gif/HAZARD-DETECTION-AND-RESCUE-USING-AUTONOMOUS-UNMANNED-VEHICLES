const express = require("express");

const router =
  express.Router();

const {
  generateCoverage
} =
  require("../controllers/coverageController");


router.post(
  "/generate",
  generateCoverage
);


module.exports = router;