const Project = require("../models/Project");
const aStar = require("../utils/astar");
const { explainPath } = require("../utils/gemini");

// =====================================================
// RESCUE PATH
// =====================================================

const getPath = async (req, res) => {
  try {
    const {
      projectId,
      start,
      end,
    } = req.body;

    // =================================================
    // VALIDATION
    // =================================================

    if (!projectId) {
      return res.status(400).json({
        success: false,
        message: "Project ID is required.",
      });
    }

    if (
      !Array.isArray(start) ||
      start.length !== 2
    ) {
      return res.status(400).json({
        success: false,
        message: "Valid start point is required.",
      });
    }

    if (
      !Array.isArray(end) ||
      end.length !== 2
    ) {
      return res.status(400).json({
        success: false,
        message: "Valid end point is required.",
      });
    }

    // =================================================
    // LOAD LATEST PROJECT FROM MONGODB
    // =================================================

    const project =
      await Project.findById(projectId);

    if (!project) {
      return res.status(404).json({
        success: false,
        message: "Project not found.",
      });
    }

    // =================================================
    // USE DATABASE GRID
    // =================================================

    const grid =
      project.grid;

    if (
      !Array.isArray(grid) ||
      grid.length === 0 ||
      !Array.isArray(grid[0])
    ) {
      return res.status(400).json({
        success: false,
        message: "Project grid is invalid.",
      });
    }

    // =================================================
    // NORMALISE GRID VALUES
    // =================================================
    //
    // MongoDB may contain 0/1 as numbers or strings.
    //
    // 0 = free
    // 1 = obstacle
    // =================================================

    const normalizedGrid =
      grid.map((row) =>
        row.map((cell) =>
          Number(cell) === 1
            ? 1
            : 0
        )
      );

    // =================================================
    // ALSO APPLY PROJECT OBSTACLES
    // =================================================
    //
    // This is important because an obstacle may exist
    // in project.obstacles even if the grid has not been
    // synchronised yet.
    // =================================================

    if (
      Array.isArray(project.obstacles)
    ) {

      for (
        const obstacle of project.obstacles
      ) {

        if (
          !Array.isArray(obstacle) ||
          obstacle.length !== 2
        ) {
          continue;
        }

        const row =
          Number(obstacle[0]);

        const col =
          Number(obstacle[1]);

        if (
          Number.isInteger(row) &&
          Number.isInteger(col) &&
          row >= 0 &&
          col >= 0 &&
          row < normalizedGrid.length &&
          col < normalizedGrid[0].length
        ) {

          normalizedGrid[row][col] =
            1;

        }

      }

    }

    // =================================================
    // NORMALISE START / END
    // =================================================

    const normalizedStart = [
      Number(start[0]),
      Number(start[1]),
    ];

    const normalizedEnd = [
      Number(end[0]),
      Number(end[1]),
    ];

    // =================================================
    // CHECK START / END BOUNDS
    // =================================================

    const isInside =
      (position) => {

        const [row, col] =
          position;

        return (
          Number.isInteger(row) &&
          Number.isInteger(col) &&
          row >= 0 &&
          col >= 0 &&
          row < normalizedGrid.length &&
          col < normalizedGrid[0].length
        );

      };

    if (!isInside(normalizedStart)) {

      return res.status(400).json({
        success: false,
        message:
          "Point A is outside the map.",
      });

    }

    if (!isInside(normalizedEnd)) {

      return res.status(400).json({
        success: false,
        message:
          "Point B is outside the map.",
      });

    }

    // =================================================
    // DO NOT ALLOW OBSTACLE START / END
    // =================================================

    if (
      normalizedGrid[
        normalizedStart[0]
      ][
        normalizedStart[1]
      ] === 1
    ) {

      return res.status(400).json({
        success: false,
        message:
          "Point A cannot be placed on an obstacle.",
      });

    }

    if (
      normalizedGrid[
        normalizedEnd[0]
      ][
        normalizedEnd[1]
      ] === 1
    ) {

      return res.status(400).json({
        success: false,
        message:
          "Point B cannot be placed on an obstacle.",
      });

    }

    // =================================================
    // DEBUG INFORMATION
    // =================================================

    console.log(
      "\n========================================"
    );

    console.log(
      "🚑 Rescue Path Planning"
    );

    console.log(
      "Project:",
      projectId
    );

    console.log(
      "Point A:",
      normalizedStart
    );

    console.log(
      "Point B:",
      normalizedEnd
    );

    console.log(
      "Obstacles in project:",
      Array.isArray(project.obstacles)
        ? project.obstacles.length
        : 0
    );

    console.log(
      "========================================"
    );

    // =================================================
    // RUN A*
    // =================================================

    const result =
      aStar(
        normalizedGrid,
        normalizedStart,
        normalizedEnd
      );

    // =================================================
    // NO PATH
    // =================================================

    if (
      !result.path ||
      result.path.length === 0
    ) {

      return res.json({
        success: true,

        path: [],

        visited:
          result.visited || [],

        explanation:
          "No safe rescue path exists between Point A and Point B.",
      });

    }

    // =================================================
    // FINAL SAFETY CHECK
    // =================================================
    //
    // Never return a path containing an obstacle.
    // =================================================

    const invalidPathCell =
      result.path.find(
        (cell) => {

          const row =
            Number(cell[0]);

          const col =
            Number(cell[1]);

          return (
            !isInside([row, col]) ||
            normalizedGrid[row][col] === 1
          );

        }
      );

    if (invalidPathCell) {

      console.log(
        "❌ A* returned an invalid path cell:",
        invalidPathCell
      );

      return res.status(500).json({

        success: false,

        message:
          "Generated rescue path contains an obstacle. Path rejected.",

      });

    }

    // =================================================
    // GEMINI EXPLANATION
    // =================================================

    let explanation = "";

    try {

      explanation =
        await explainPath(
          normalizedGrid,
          result.path,
          normalizedStart,
          normalizedEnd
        );

    } catch (geminiError) {

      console.log(
        "Gemini explanation error:",
        geminiError.message
      );

      explanation =
        "Safe rescue path generated successfully.";

    }

    // =================================================
    // RESPONSE
    // =================================================

    return res.json({

      success: true,

      path:
        result.path,

      visited:
        result.visited || [],

      explanation,

    });

  } catch (error) {

    console.error(
      "Rescue Path Error:",
      error
    );

    return res.status(500).json({

      success: false,

      message:
        "Rescue path generation failed.",

      error:
        error.message,

    });

  }

};

// =====================================================
// ROBOT PATH
// =====================================================

const planRobotPath = async (
  req,
  res
) => {

  try {

    const {
      projectId,
      start,
      end,
    } = req.body;

    if (!projectId) {

      return res.status(400).json({
        success: false,
        message:
          "Project ID is required.",
      });

    }

    const project =
      await Project.findById(
        projectId
      );

    if (!project) {

      return res.status(404).json({
        success: false,
        message:
          "Project not found.",
      });

    }

    const result =
      aStar(
        project.grid,
        start,
        end
      );

    return res.json({

      success: true,

      path:
        result.path,

      visited:
        result.visited,

    });

  } catch (error) {

    console.error(
      "Robot Path Error:",
      error
    );

    return res.status(500).json({

      success: false,

      message:
        "Robot path planning failed.",

      error:
        error.message,

    });

  }

};

// =====================================================
// MULTI-AGENT PATH
// =====================================================

const multiAgentPath = async (
  req,
  res
) => {

  try {

    const {
      grid,
      agents,
    } = req.body;

    if (
      !Array.isArray(grid) ||
      !Array.isArray(agents)
    ) {

      return res.status(400).json({
        success: false,
        message:
          "Grid and agents are required.",
      });

    }

    const paths = [];

    for (
      const agent of agents
    ) {

      if (
        !Array.isArray(agent.start) ||
        !Array.isArray(agent.end)
      ) {

        continue;

      }

      const result =
        aStar(
          grid,
          agent.start,
          agent.end
        );

      paths.push({

        agentId:
          agent.id,

        path:
          result.path,

        visited:
          result.visited,

      });

    }

    return res.json({

      success: true,

      paths,

    });

  } catch (error) {

    console.error(
      "Multi Agent Path Error:",
      error
    );

    return res.status(500).json({

      success: false,

      message:
        "Multi-agent path planning failed.",

      error:
        error.message,

    });

  }

};

// =====================================================
// EXPORT
// =====================================================

module.exports = {

  getPath,

  planRobotPath,

  multiAgentPath,

};