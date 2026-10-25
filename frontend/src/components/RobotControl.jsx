
import { useState } from "react";

const ROBOT_IDS = ["R1", "R2"];

const createInitialState = () => ({
  status: "Disconnected",
  lastCommand: "STOP",
  loading: false,
});

function RobotControl() {
  const [robots, setRobots] = useState({
    R1: createInitialState(),
    R2: createInitialState(),
  });

  // Update only the selected robot.
  const updateRobot = (robotId, updates) => {
    setRobots((previous) => ({
      ...previous,
      [robotId]: {
        ...previous[robotId],
        ...updates,
      },
    }));
  };

  // ===================================
  // Fetch Status for a Specific Robot
  // ===================================
  const fetchStatus = async (robotId) => {
    try {
      const response = await fetch(
        `http://localhost:5000/api/robot/status?robotId=${robotId}`
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to fetch robot status");
      }

      updateRobot(robotId, {
        status: data.robotStatus.connected
          ? "Connected"
          : "Disconnected",
      });
    } catch (error) {
      console.error(`${robotId} status error:`, error);

      updateRobot(robotId, {
        status: "Backend Offline",
      });
    }
  };

  // ===================================
  // Connect a Specific Robot
  // ===================================
  const connectRobot = async (robotId) => {
    updateRobot(robotId, { loading: true });

    try {
      const response = await fetch(
        `http://localhost:5000/api/robot/connect?robotId=${robotId}`
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Connection failed");
      }

      updateRobot(robotId, {
        status: data.robotStatus.connected
          ? "Connected"
          : data.robotStatus.mode === "Simulation"
          ? "Simulation"
          : "Disconnected",
        lastCommand: data.robotStatus.lastCommand || "STOP",
      });

      alert(`${robotId}: ${data.message}`);
    } catch (error) {
      console.error(`${robotId} connection error:`, error);

      updateRobot(robotId, {
        status: "Disconnected",
      });

      alert(`Failed to connect ${robotId}. Check the backend and robot IP.`);
    } finally {
      updateRobot(robotId, { loading: false });
    }
  };

  // ===================================
  // Send Command to a Specific Robot
  // ===================================
  const sendCommand = async (robotId, command) => {
    updateRobot(robotId, { loading: true });

    try {
      const response = await fetch(
        "http://localhost:5000/api/robot/send-command",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            robotId,
            command,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Command failed");
      }

      updateRobot(robotId, {
        lastCommand: command,
        status: data.simulation
          ? "Simulation"
          : data.robotStatus?.connected
          ? "Connected"
          : "Disconnected",
      });
    } catch (error) {
      console.error(`${robotId} command error:`, error);

      updateRobot(robotId, {
        status: "Disconnected",
      });

      alert(`Failed to send ${command} to ${robotId}.`);
    } finally {
      updateRobot(robotId, { loading: false });
    }
  };

  // ===================================
  // Render a Robot Control Panel
  // ===================================
  const renderRobotPanel = (robotId) => {
    const robot = robots[robotId];

    const statusColor =
      robot.status === "Connected"
        ? "bg-green-500"
        : robot.status === "Simulation"
        ? "bg-yellow-500"
        : "bg-red-500";

    return (
      <section
        key={robotId}
        className="bg-white rounded-2xl shadow-lg p-6 border border-slate-200"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-3">
          <h2 className="text-2xl font-bold text-cyan-600">
            Robot {robotId}
          </h2>

          <button
            onClick={() => connectRobot(robotId)}
            disabled={robot.loading}
            className="px-4 py-2 bg-green-600 text-white rounded-xl hover:bg-green-700 transition disabled:opacity-50"
          >
            {robot.loading ? "Please wait..." : "Connect"}
          </button>
        </div>

        <p className="text-gray-600 mb-5">
          Control Robot {robotId} independently.
        </p>

        {/* STATUS */}

        <div className="flex items-center gap-2 mb-6">
          <div className={`w-3 h-3 rounded-full ${statusColor}`} />

          <span className="text-sm font-medium text-gray-700">
            {robot.status}
          </span>

          <button
            onClick={() => fetchStatus(robotId)}
            className="ml-auto text-sm text-cyan-600 hover:text-cyan-800 font-medium"
          >
            Refresh status
          </button>
        </div>

        {/* CONTROL PAD */}

        <div className="flex flex-col items-center gap-3">
          <button
            onClick={() => sendCommand(robotId, "FORWARD")}
            disabled={robot.loading}
            className="w-32 px-5 py-3 bg-cyan-500 text-white rounded-xl hover:bg-cyan-600 transition disabled:opacity-50"
          >
            ▲ Forward
          </button>

          <div className="flex flex-wrap justify-center gap-2">
            <button
              onClick={() => sendCommand(robotId, "LEFT")}
              disabled={robot.loading}
              className="px-4 py-3 bg-slate-700 text-white rounded-xl hover:bg-slate-800 transition disabled:opacity-50"
            >
              ◀ Left
            </button>

            <button
              onClick={() => sendCommand(robotId, "STOP")}
              disabled={robot.loading}
              className="px-4 py-3 bg-red-500 text-white rounded-xl hover:bg-red-600 transition disabled:opacity-50"
            >
              ■ Stop
            </button>

            <button
              onClick={() => sendCommand(robotId, "RIGHT")}
              disabled={robot.loading}
              className="px-4 py-3 bg-slate-700 text-white rounded-xl hover:bg-slate-800 transition disabled:opacity-50"
            >
              Right ▶
            </button>
          </div>

          <button
            onClick={() => sendCommand(robotId, "BACKWARD")}
            disabled={robot.loading}
            className="w-32 px-5 py-3 bg-cyan-500 text-white rounded-xl hover:bg-cyan-600 transition disabled:opacity-50"
          >
            ▼ Backward
          </button>
        </div>

        {/* LAST COMMAND */}

        <div className="mt-6 pt-4 border-t border-slate-200 text-center">
          <p className="text-sm text-gray-500">Last Command</p>

          <p className="font-bold text-slate-800">
            {robot.lastCommand}
          </p>
        </div>
      </section>
    );
  };

  return (
    <div>
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {ROBOT_IDS.map((robotId) => renderRobotPanel(robotId))}
      </div>
    </div>
  );
}

export default RobotControl;

