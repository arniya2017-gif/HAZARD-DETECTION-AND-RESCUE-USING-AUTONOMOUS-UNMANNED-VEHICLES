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
  // CREATE EMPTY 20 x 20 GRID
  // ==========================================

  const createEmptyGrid = () => {

    return Array.from(
      { length: 20 },
      () => Array(20).fill(0)
    );

  };


  // ==========================================
  // SUBMIT
  // ==========================================

  const handleSubmit = async (e) => {

    e.preventDefault();


    // ==============================
    // BASIC VALIDATION
    // ==============================

    if (!projectName) {

      alert("Enter a project name");

      return;
    }


    if (!length || !width) {

      alert("Enter the actual area length and width");

      return;
    }


    if (
      Number(length) <= 0 ||
      Number(width) <= 0
    ) {

      alert("Length and width must be greater than 0");

      return;
    }


    // ==============================
    // UPLOAD MAP MODE
    // ==============================

    if (mapMode === "upload" && !file) {

      alert("Please upload a map image");

      return;
    }


    try {

      setLoading(true);


      // ======================================
      // EMPTY MAP
      // ======================================

      if (mapMode === "empty") {

  const grid = createEmptyGrid();

  const token =
    localStorage.getItem("token");


  const res = await axios.post(

    "http://localhost:5000/api/projects/create",

    {

      projectName,

      grid,

      actualLength:
        Number(length),

      actualWidth:
        Number(width),

    },

    {

      headers: {

        Authorization:
          `Bearer ${token}`,

      },

    }

  );


  navigate(

    `/map/${res.data.project._id}`,

    {

      state: {

        grid:
          res.data.project.grid,

        projectName:
          res.data.project.projectName,

        actualLength:
          res.data.project.actualLength,

        actualWidth:
          res.data.project.actualWidth,

        mapMode:
          "empty",

        robotPosition:
          null,

      },

    }

  );


  return;
}

      // ======================================
      // UPLOADED MAP
      // ======================================

      const formData = new FormData();


      formData.append(
        "projectName",
        projectName
      );


      formData.append(
        "map",
        file
      );


      // Send physical dimensions too
      formData.append(
        "actualLength",
        length
      );


      formData.append(
        "actualWidth",
        width
      );


      const token =
        localStorage.getItem("token");


      const res = await axios.post(

        "http://localhost:5000/api/projects/upload-map",

        formData,

        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }

      );


      // ======================================
      // OPEN MAP EDITOR
      // ======================================

      navigate(
        `/map/${res.data.project._id}`,

        {

          state: {

            grid:
              res.data.project.grid,

            projectName:
              res.data.project.projectName,

            actualLength:
              Number(length),

            actualWidth:
              Number(width),

            mapMode: "upload",

            robotPosition: null,

          },

        }

      );


    } catch (err) {

      console.log(err);

      alert("Project creation failed");

    } finally {

      setLoading(false);

    }

  };


  // ==========================================
  // UI
  // ==========================================

  return (

    <div className="min-h-screen bg-slate-100 flex justify-center items-center p-10">

      <div className="bg-white p-10 rounded-3xl shadow-2xl w-full max-w-xl">


        {/* ================================= */}
        {/* TITLE */}
        {/* ================================= */}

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


          {/* ================================= */}
          {/* PROJECT NAME */}
          {/* ================================= */}

          <div>

            <label className="block text-sm font-semibold text-slate-700 mb-2">

              Project Name

            </label>


            <input
              type="text"
              placeholder="Example: Factory Inspection"
              value={projectName}
              onChange={(e) =>
                setProjectName(e.target.value)
              }
              className="w-full border border-slate-300 rounded-xl px-4 py-3 text-slate-800 outline-none focus:ring-2 focus:ring-cyan-400"
            />

          </div>


          {/* ================================= */}
          {/* MAP MODE */}
          {/* ================================= */}

          <div>

            <label className="block text-sm font-semibold text-slate-700 mb-3">

              Environment Map

            </label>


            <div className="grid grid-cols-2 gap-4">


              {/* UPLOAD */}

              <button
                type="button"
                onClick={() =>
                  setMapMode("upload")
                }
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


              {/* EMPTY */}

              <button
                type="button"
                onClick={() =>
                  setMapMode("empty")
                }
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

                  Let the robot discover the environment.

                </div>

              </button>


            </div>

          </div>


          {/* ================================= */}
          {/* FILE UPLOAD */}
          {/* ================================= */}

          {mapMode === "upload" && (

            <div>

              <label className="block text-sm font-semibold text-slate-700 mb-2">

                Map Image

              </label>


              <input
                type="file"
                accept="image/*"
                onChange={(e) =>
                  setFile(e.target.files[0])
                }
                className="w-full text-slate-700"
              />


              <p className="text-xs text-gray-500 mt-2">

                Supported formats: JPG, JPEG, PNG

              </p>

            </div>

          )}


          {/* ================================= */}
          {/* ACTUAL AREA DIMENSIONS */}
          {/* ================================= */}

          <div>

            <label className="block text-sm font-semibold text-slate-700 mb-3">

              Actual Area Dimensions

            </label>


            <div className="grid grid-cols-2 gap-4">


              {/* LENGTH */}

              <div>

                <label className="block text-xs text-gray-500 mb-1">

                  Length (metres)

                </label>


                <input
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="Example: 50"
                  value={length}
                  onChange={(e) =>
                    setLength(e.target.value)
                  }
                  className="w-full border border-slate-300 rounded-xl px-4 py-3 text-slate-800 outline-none focus:ring-2 focus:ring-cyan-400"
                />

              </div>


              {/* WIDTH */}

              <div>

                <label className="block text-xs text-gray-500 mb-1">

                  Width (metres)

                </label>


                <input
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="Example: 30"
                  value={width}
                  onChange={(e) =>
                    setWidth(e.target.value)
                  }
                  className="w-full border border-slate-300 rounded-xl px-4 py-3 text-slate-800 outline-none focus:ring-2 focus:ring-cyan-400"
                />

              </div>


            </div>


            <p className="text-xs text-gray-500 mt-2">

              These dimensions represent the actual
              physical environment being inspected.

            </p>

          </div>


          {/* ================================= */}
          {/* INFO BOX */}
          {/* ================================= */}

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">

            <p className="text-sm text-slate-600">

              <strong>Next step:</strong>{" "}

              After creating the project, you will
              select the robot's starting position
              directly on the map or using physical
              coordinates.

            </p>

          </div>


          {/* ================================= */}
          {/* SUBMIT */}
          {/* ================================= */}

          <button
            type="submit"
            disabled={loading}
            className="bg-cyan-500 hover:bg-cyan-600 disabled:bg-cyan-300 text-white py-3 rounded-xl text-lg font-semibold transition"
          >

            {loading
              ? "Creating Project..."
              : "Create Project"}

          </button>


        </form>

      </div>

    </div>

  );

}

export default CreateProject;