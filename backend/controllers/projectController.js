const path = require("path");
const fs = require("fs");
const { spawn } = require("child_process");
const Project = require("../models/Project");

// =====================================
// Upload Map Controller
// =====================================
const uploadMap = async (req, res) => {
  let imagePath;

  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "No image uploaded",
      });
    }

    const projectName = req.body.projectName?.trim();
    const actualLength = Number(req.body.actualLength);
    const actualWidth = Number(req.body.actualWidth);

    if (!projectName) {
      return res.status(400).json({
        success: false,
        message: "Project name is required",
      });
    }

    if (
      !Number.isFinite(actualLength) ||
      !Number.isFinite(actualWidth) ||
      actualLength <= 0 ||
      actualWidth <= 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Valid map length and width in metres are required",
      });
    }

    // Every grid cell represents 0.2 metres (20 cm).
    const CELL_SIZE_METRES = 0.2;
    const EPSILON = 0.000001;

    const lengthCells = actualLength / CELL_SIZE_METRES;
    const widthCells = actualWidth / CELL_SIZE_METRES;

    if (
      Math.abs(lengthCells - Math.round(lengthCells)) > EPSILON ||
      Math.abs(widthCells - Math.round(widthCells)) > EPSILON
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Map length and width must be multiples of 0.2 metres (20 cm)",
      });
    }

    const rows = Math.round(lengthCells);
    const cols = Math.round(widthCells);

    if (rows * cols > 100000) {
      return res.status(400).json({
        success: false,
        message: "Map is too large to convert",
      });
    }

    // Create uploads folder if it does not exist.
    const uploadsDir = path.join(__dirname, "../uploads");

    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }

    // Save the uploaded image using a unique filename.
    const safeOriginalName = path
      .basename(req.file.originalname || "map.png")
      .replace(/[^a-zA-Z0-9._-]/g, "_");

    imagePath = path.join(
      uploadsDir,
      `${Date.now()}-${safeOriginalName}`
    );

    fs.writeFileSync(imagePath, req.file.buffer);

    // Python grid converter.
    const scriptPath = path.join(
      __dirname,
      "../python/grid_converter.py"
    );

    // Pass the image and physical dimensions to Python.
    const pythonProcess = spawn("python", [
      scriptPath,
      imagePath,
      String(actualLength),
      String(actualWidth),
    ]);

    let dataString = "";
    let errorString = "";
    let processError = null;

    pythonProcess.stdout.on("data", (data) => {
      dataString += data.toString();
    });

    pythonProcess.stderr.on("data", (data) => {
      errorString += data.toString();
      console.error("PYTHON ERROR:", data.toString());
    });

    pythonProcess.on("error", (err) => {
      processError = err;
    });

    pythonProcess.on("close", async (code) => {
      try {
        if (processError) {
          console.error("Could not start Python:", processError);

          return res.status(500).json({
            success: false,
            message:
              "Could not start Python. Check that Python is installed and available in PATH.",
          });
        }

        if (code !== 0) {
          console.error("Grid conversion process failed:", errorString);

          let pythonMessage = "Grid conversion failed";

          try {
            const errorResult = JSON.parse(dataString);

            if (errorResult.error) {
              pythonMessage = errorResult.error;
            }
          } catch {
            // Python did not return valid JSON.
          }

          return res.status(500).json({
            success: false,
            message: pythonMessage,
          });
        }

        let parsed;

        try {
          parsed = JSON.parse(dataString);
        } catch (err) {
          console.error("Invalid Python output:", dataString);

          return res.status(500).json({
            success: false,
            message: "Python returned an invalid grid response",
          });
        }

        if (parsed.error) {
          return res.status(400).json({
            success: false,
            message: parsed.error,
          });
        }

        const grid = parsed.grid;

        // Confirm that Python returned the expected grid dimensions.
        if (
          !Array.isArray(grid) ||
          grid.length !== rows ||
          !grid.every(
            (row) =>
              Array.isArray(row) &&
              row.length === cols &&
              row.every((cell) => cell === 0 || cell === 1)
          )
        ) {
          console.error("Unexpected grid dimensions or cell values");

          return res.status(500).json({
            success: false,
            message:
              "The converted grid does not match the specified map dimensions",
          });
        }

        // Generate a text thumbnail for the project.
        const thumbnail = grid
          .map((row) =>
            row
              .map((cell) => (cell === 1 ? "⬛" : "⬜"))
              .join("")
          )
          .join("\n");

        // Save the project.
        const project = await Project.create({
          user: req.user._id,
          projectName,
          grid,
          thumbnail,
          actualLength,
          actualWidth,
        });

        return res.status(201).json({
          success: true,
          project,
          rows,
          cols,
          cellSizeMetres: CELL_SIZE_METRES,
        });
      } catch (err) {
        console.error("Upload Map Conversion Error:", err);

        if (!res.headersSent) {
          return res.status(500).json({
            success: false,
            message: "Grid conversion or project creation failed",
          });
        }
      }
    });
  } catch (err) {
    console.error("Upload Map Error:", err);

    return res.status(500).json({
      success: false,
      message: "Upload failed",
    });
  }
};

// =====================================
// Path Finding Controller
// =====================================
const aStar = require("../utils/astar");

const getPath = async (req, res) => {
  try {
    const { grid, start, end } = req.body;

    if (!grid || !start || !end) {
      return res.status(400).json({
        success: false,
        message: "grid, start and end required",
      });
    }

    const result = aStar(grid, start, end);

    return res.json({
      success: true,
      path: result.path || [],
      visited: result.visited || [],
      explanation:
        "Path generated successfully using occupancy grid navigation",
    });
  } catch (err) {
    console.error("Path Finding Error:", err);

    return res.status(500).json({
      success: false,
      message: "Path generation failed",
    });
  }
};

// =====================================
// Create Empty Project
// =====================================
const createProject = async (req, res) => {
  try {
    const {
      projectName,
      grid,
      actualLength,
      actualWidth,
    } = req.body;

    if (!projectName) {
      return res.status(400).json({
        success: false,
        message: "Project name is required",
      });
    }

    if (!Array.isArray(grid) || grid.length === 0) {
      return res.status(400).json({
        success: false,
        message: "A valid grid is required",
      });
    }

    const CELL_SIZE_METRES = 0.2;
    const EPSILON = 0.000001;

    const length = Number(actualLength);
    const width = Number(actualWidth);

    if (
      !Number.isFinite(length) ||
      !Number.isFinite(width) ||
      length <= 0 ||
      width <= 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Valid map length and width in metres are required",
      });
    }

    if (
      Math.abs(length / CELL_SIZE_METRES -
        Math.round(length / CELL_SIZE_METRES)) > EPSILON ||
      Math.abs(width / CELL_SIZE_METRES -
        Math.round(width / CELL_SIZE_METRES)) > EPSILON
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Map length and width must be multiples of 0.2 metres (20 cm)",
      });
    }

    const expectedRows = Math.round(length / CELL_SIZE_METRES);
    const expectedCols = Math.round(width / CELL_SIZE_METRES);

    if (
      grid.length !== expectedRows ||
      !grid.every(
        (row) =>
          Array.isArray(row) &&
          row.length === expectedCols &&
          row.every((cell) => cell === 0 || cell === 1)
      )
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Grid dimensions must match the map dimensions at 20 cm per cell",
      });
    }

    const project = await Project.create({
      user: req.user._id,
      projectName: projectName.trim(),
      grid,
      actualLength: length,
      actualWidth: width,
    });

    return res.status(201).json({
      success: true,
      project,
    });
  } catch (err) {
    console.error("Create Project Error:", err);

    return res.status(500).json({
      success: false,
      message: "Project creation failed",
      error: err.message,
    });
  }
};

module.exports = {
  uploadMap,
  createProject,
  getPath,
};