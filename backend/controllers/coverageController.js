
const {
  generateCoveragePath,
} = require("../utils/coverage");


// =====================================================
// GENERATE COVERAGE
// =====================================================

const generateCoverage = async (
  req,
  res
) => {

  try {

    const {
      grid,
      start,
      robotId = "R1",
    } = req.body;


    // =================================================
    // VALIDATION
    // =================================================

    if (
      !Array.isArray(grid) ||
      grid.length === 0 ||
      !Array.isArray(grid[0]) ||
      grid[0].length === 0
    ) {

      return res.status(400).json({

        success: false,

        message:
          "A valid grid is required.",

      });

    }


    if (
      !["R1", "R2"].includes(robotId)
    ) {

      return res.status(400).json({

        success: false,

        message:
          "Invalid robotId. Use R1 or R2.",

      });

    }


    if (
      start !== undefined &&
      (
        !Array.isArray(start) ||
        start.length !== 2 ||
        !Number.isFinite(Number(start[0])) ||
        !Number.isFinite(Number(start[1]))
      )
    ) {

      return res.status(400).json({

        success: false,

        message:
          "Start must contain a valid row and column.",

      });

    }


    // =================================================
    // GENERATE COVERAGE PATH
    // =================================================

    const result =
      generateCoveragePath(
        grid,
        start
      );


    // =================================================
    // RESPONSE
    // =================================================

    return res.json({

      success: true,

      robotId,

      coveragePath:
        result.path,

      visited:
        result.visited,

      totalCells:
        result.visited.length,

    });

  } catch (error) {

    console.log(
      "Coverage Error:",
      error
    );


    return res.status(500).json({

      success: false,

      message:
        "Coverage generation failed.",

      error:
        error.message,

    });

  }

};


// =====================================================
// EXPORT
// =====================================================

module.exports = {

  generateCoverage,

};
