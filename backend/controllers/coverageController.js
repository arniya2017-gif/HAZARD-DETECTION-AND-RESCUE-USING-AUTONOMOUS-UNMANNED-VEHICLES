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
    } = req.body;


    // =================================================
    // VALIDATION
    // =================================================

    if (!grid) {

      return res.status(400).json({

        success: false,

        message:
          "Grid is required.",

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