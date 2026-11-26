import { useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";

function CreateProject() {
  const [projectName, setProjectName] = useState("");
  const [mapMode, setMapMode] = useState("upload");
  const [file, setFile] = useState(null);
  const [length, setLength] = useState("");
  const [width, setWidth] = useState("");
  const [loading, setLoading] = useState(false);

  const navigate = useNavigate();

  // ==========================================
  // GRID CONFIGURATION
  // 1 CELL = 0.2 m x 0.2 m (20 cm x 20 cm)
  // ==========================================

  const CELL_SIZE_METRES = 0.2;
  const CELLS_PER_METRE = 1 / CELL_SIZE_METRES;
  const MAX_GRID_CELLS = 100000;

  // ==========================================
  // CREATE EMPTY GRID FROM PHYSICAL DIMENSIONS
  // ==========================================

  const createEmptyGrid = (lengthMetres, widthMetres) => {
    const rows = Math.round(lengthMetres * CELLS_PER_METRE);
    const cols = Math.round(widthMetres * CELLS_PER_METRE);

    return Array.from(
      { length: rows },
      () => Array(cols).fill(0)
    );
  };

  // ==========================================
  // SUBMIT
  // ==========================================

  const handleSubmit = async (e) => {
    e.preventDefault();

    // ==========================================
    // BASIC VALIDATION
    // ==========================================

    if (!projectName.trim()) {
      alert("Enter a project name");
      return;
    }

    if (length === "" || width === "") {
      alert("Enter the actual area length and width");
      return;
    }

    const lengthMetres = Number(length);
    const widthMetres = Number(width);

    if (
      !Number.isFinite(lengthMetres) ||
      !Number.isFinite(widthMetres) ||
      lengthMetres <= 0 ||
      widthMetres <= 0
    ) {
      alert("Length and width must be greater than 0");
      return;
    }

    // ==========================================
    // CALCULATE GRID DIMENSIONS
    // ==========================================

    const rows = Math.round(lengthMetres * CELLS_PER_METRE);
    const cols = Math.round(widthMetres * CELLS_PER_METRE);

    // Require dimensions to map exactly to 0.2 m cells.
    const lengthMatchesGrid =
      Math.abs(lengthMetres * CELLS_PER_METRE - rows) < 1e-8;

    const widthMatchesGrid =
      Math.abs(widthMetres * CELLS_PER_METRE - cols) < 1e-8;

    if (!lengthMatchesGrid || !widthMatchesGrid) {
      alert(
        "Length and width must be multiples of 0.2 metres (20 cm) " +
        "because each grid cell represents 0.2 m."
      );
      return;
    }

    if (rows * cols > MAX_GRID_CELLS) {
      alert(
        `This map would contain ${rows * cols} cells. ` +
        `Please use dimensions with no more than ${MAX_GRID_CELLS} cells.`
      );
      return;
    }

    // ==========================================
    // UPLOAD VALIDATION
    // ==========================================

    if (mapMode === "upload" && !file) {
      alert("Please upload a map image");
      return;
    }

    try {
      setLoading(true);

      const token = localStorage.getItem("token");

      // ==========================================
      // EMPTY MAP
      // ==========================================

      if (mapMode === "empty") {
        const grid = createEmptyGrid(
          lengthMetres,
          widthMetres
        );

        const res = await axios.post(
          "http://localhost:5000/api/projects/create",
          {
            projectName: projectName.trim(),
            grid,
            actualLength: lengthMetres,
            actualWidth: widthMetres,
          },
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

        const project = res.data.project;

        navigate(`/map/${project._id}`, {
          state: {
            grid: project.grid,
            projectName: project.projectName,
            actualLength: project.actualLength,
            actualWidth: project.actualWidth,
            mapMode: "empty",
            robotPosition: null,
          },
        });

        return;
      }

      // ==========================================
      // UPLOADED MAP
      // ==========================================

      const formData = new FormData();

      formData.append("projectName", projectName.trim());
      formData.append("map", file);
      formData.append("actualLength", String(lengthMetres));
      formData.append("actualWidth", String(widthMetres));

      const res = await axios.post(
        "http://localhost:5000/api/projects/upload-map",
        formData,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      // ==========================================
      // OPEN MAP EDITOR
      // ==========================================

      const project = res.data.project;

      navigate(`/map/${project._id}`, {
        state: {
          grid: project.grid,
          projectName: project.projectName,
          actualLength: project.actualLength ?? lengthMetres,
          actualWidth: project.actualWidth ?? widthMetres,
          mapMode: "upload",
          robotPosition: null,
        },
      });
    } catch (err) {
      console.error(
        "Project creation error:",
        err.response?.data || err.message
      );

      alert(
        err.response?.data?.message ||
        "Project creation failed"
      );
    } finally {
      setLoading(false);
    }
  };

  // ==========================================
  // GRID PREVIEW
  // ==========================================

  const previewRows =
    length !== "" && Number(length) > 0
      ? Math.round(Number(length) * CELLS_PER_METRE)
      : 0;

  const previewCols =
    width !== "" && Number(width) > 0
      ? Math.round(Number(width) * CELLS_PER_METRE)
      : 0;

  const validPreview =
    Number.isFinite(previewRows) &&
    Number.isFinite(previewCols) &&
    previewRows > 0 &&
    previewCols > 0;

  return (
    <div className="min-h-screen bg-slate-100 flex justify-center items-center p-10">
      <div className="bg-white p-10 rounded-3xl shadow-2xl w-full max-w-xl">
        <h1 className="text-4xl font-bold text-slate-800 mb-3">
          Create Project
        </h1>

        <p className="text-gray-500 mb-8">
          Configure the environment before starting
          the autonomous inspection mission.
        </p>

        <form
          onSubmit={handleSubmit}
          className="flex flex-col gap-6"
        >
          {/* PROJECT NAME */}

          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-2">
              Project Name
            </label>

            <input
              type="text"
              placeholder="Example: Factory Inspection"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              className="w-full border border-slate-300 rounded-xl px-4 py-3 text-slate-800 outline-none focus:ring-2 focus:ring-cyan-400"
            />
          </div>

          {/* MAP MODE */}

          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-3">
              Environment Map
            </label>

            <div className="grid grid-cols-2 gap-4">
              <button
                type="button"
                onClick={() => setMapMode("upload")}
                className={`p-4 rounded-xl border-2 text-left transition ${
                  mapMode === "upload"
                    ? "border-cyan-500 bg-cyan-50"
                    : "border-slate-200 bg-white"
                }`}
              >
                <div className="text-lg font-bold text-slate-800">
                  Upload Map
                </div>

                <div className="text-sm text-gray-500 mt-1">
                  Use an existing floor/occupancy map.
                </div>
              </button>

              <button
                type="button"
                onClick={() => setMapMode("empty")}
                className={`p-4 rounded-xl border-2 text-left transition ${
                  mapMode === "empty"
                    ? "border-cyan-500 bg-cyan-50"
                    : "border-slate-200 bg-white"
                }`}
              >
                <div className="text-lg font-bold text-slate-800">
                  Empty Map
                </div>

                <div className="text-sm text-gray-500 mt-1">
                  Create an empty grid for the environment.
                </div>
              </button>
            </div>
          </div>

          {/* FILE UPLOAD */}

          {mapMode === "upload" && (
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-2">
                Map Image
              </label>

              <input
                type="file"
                accept="image/jpeg,image/png,image/jpg"
                onChange={(e) =>
                  setFile(e.target.files?.[0] || null)
                }
                className="w-full text-slate-700"
              />

              <p className="text-xs text-gray-500 mt-2">
                Supported formats: JPG, JPEG, PNG
              </p>
            </div>
          )}

          {/* PHYSICAL DIMENSIONS */}

          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-3">
              Actual Area Dimensions
            </label>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-gray-500 mb-1">
                  Length (metres)
                </label>

                <input
                  type="number"
                  min="0.2"
                  step="0.2"
                  placeholder="Example: 1"
                  value={length}
                  onChange={(e) => setLength(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl px-4 py-3 text-slate-800 outline-none focus:ring-2 focus:ring-cyan-400"
                />
              </div>

              <div>
                <label className="block text-xs text-gray-500 mb-1">
                  Width (metres)
                </label>

                <input
                  type="number"
                  min="0.2"
                  step="0.2"
                  placeholder="Example: 2"
                  value={width}
                  onChange={(e) => setWidth(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl px-4 py-3 text-slate-800 outline-none focus:ring-2 focus:ring-cyan-400"
                />
              </div>
            </div>

            <p className="text-xs text-gray-500 mt-2">
              Each grid cell represents 0.2 m × 0.2 m (20 cm × 20 cm).
              Dimensions must be multiples of 0.2 metres.
            </p>

            {/* GRID PREVIEW */}

            {mapMode === "empty" && validPreview && (
              <div className="mt-4 bg-cyan-50 border border-cyan-200 rounded-xl p-4">
                <p className="text-sm font-semibold text-slate-800">
                  Generated grid preview
                </p>

                <p className="text-sm text-slate-700 mt-1">
                  {length} m × {width} m
                </p>

                <p className="text-sm text-slate-700">
                  {previewRows} rows × {previewCols} columns
                </p>

                <p className="text-sm text-slate-700">
                  {previewRows * previewCols} total cells
                </p>
              </div>
            )}
          </div>

          {/* INFO */}

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
            <p className="text-sm text-slate-600">
              <strong>Next step:</strong>{" "}
              After creating the project, select the robot's
              starting position directly on the map or using
              physical coordinates.
            </p>
          </div>

          {/* SUBMIT */}

          <button
            type="submit"
            disabled={loading}
            className="bg-cyan-500 hover:bg-cyan-600 disabled:bg-cyan-300 text-white py-3 rounded-xl text-lg font-semibold transition"
          >
            {loading ? "Creating Project..." : "Create Project"}
          </button>
        </form>
      </div>
    </div>
  );
}

export default CreateProject;