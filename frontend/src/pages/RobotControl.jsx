
import { useEffect, useState } from "react";
import axios from "axios";
import Navbar from "../components/Navbar";

const ROBOT_IDS = ["R1", "R2"];

const createInitialState = () => ({
  status: "Checking...",
  robotMode: "",
  lastCommand: "STOP",
  commandHistory: [],
  connecting: false,
  sending: false,
});

function RobotControl() {
  const [robots, setRobots] = useState({
    R1: createInitialState(),
    R2: createInitialState(),
  });

  // Update only the selected robot's state.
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
      const res = await axios.get(
        `http://localhost:5000/api/robot/status?robotId=${robotId}`
      );

      const robotStatus = res.data.robotStatus;

      updateRobot(robotId, {
        status: robotStatus.connected ? "Connected" : "Disconnected",
        robotMode: robotStatus.mode || "Simulation",
        lastCommand: robotStatus.lastCommand || "STOP",
      });
    } catch (err) {
      console.error(`Failed to fetch ${robotId} status:`, err);

      updateRobot(robotId, {
        status: "Backend Offline",
      });
    }
  };

  // Fetch both robot statuses when the page loads.
  useEffect(() => {
    ROBOT_IDS.forEach((robotId) => {
      fetchStatus(robotId);
    });
  }, []);

  // ===================================
  // Connect a Specific Robot
  // ===================================
  const connectRobot = async (robotId) => {
    updateRobot(robotId, { connecting: true });

    try {
      const res = await axios.get(
        `http://localhost:5000/api/robot/connect?robotId=${robotId}`
      );

      const robotStatus = res.data.robotStatus;

      updateRobot(robotId, {
        status: robotStatus.connected ? "Connected" : "Disconnected",
        robotMode: robotStatus.mode || "Simulation",
        lastCommand: robotStatus.lastCommand || "STOP",
      });

      alert(`${robotId}: ${res.data.message}`);
    } catch (err) {
      console.error(`Failed to connect ${robotId}:`, err);
      updateRobot(robotId, {
        status: "Connection Failed",
      });

      alert(`Failed to connect ${robotId}. Check the backend and robot IP.`);
    } finally {
      updateRobot(robotId, { connecting: false });
    }
  };

  // ===================================
  // Send a Command to a Specific Robot
  // ===================================
  const sendCommand = async (robotId, command) => {
    updateRobot(robotId, { sending: true });

    try {
      const res = await axios.post(
        "http://localhost:5000/api/robot/send-command",
        {
          robotId,
          command,
        }
      );

      const robotStatus = res.data.robotStatus;

      updateRobot(robotId, {
        lastCommand: command,
        robotMode: robotStatus.mode || "Simulation",
        status: robotStatus.connected ? "Connected" : "Disconnected",
        commandHistory: [
          {
            command,
            time: new Date().toLocaleTimeString(),
          },
          ...robots[robotId].commandHistory,
        ],
      });
    } catch (err) {
      console.error(`Failed to send command to ${robotId}:`, err);
      alert(`Failed to send the ${command} command to ${robotId}.`);
    } finally {
      updateRobot(robotId, { sending: false });
    }
  };

  // ===================================
  // Render Controls for Each Robot
  // ===================================
  const renderRobotPanel = (robotId) => {
    const robot = robots[robotId];

    return (
      <section
        key={robotId}
        className="bg-white rounded-2xl shadow-lg p-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
          <h2 className="text-2xl font-bold text-slate-800">
            Robot {robotId}
          </h2>

          <button
            onClick={() => connectRobot(robotId)}
            disabled={robot.connecting}
            className="bg-green-600 hover:bg-green-700 disabled:bg-green-300 text-white px-5 py-3 rounded-xl font-semibold transition"
          >
            {robot.connecting ? "Connecting..." : "Connect Robot"}
          </button>
        </div>

        {/* Robot Status */}
        <div className="bg-slate-50 rounded-xl p-5 mb-6">
          <h3 className="text-lg font-bold text-cyan-600 mb-4">
            Robot Status
          </h3>

          <div className="space-y-3 text-slate-700">
            <p>
              <span className="font-bold text-slate-900">Connection: </span>
              {robot.status}
            </p>

            <p>
              <span className="font-bold text-slate-900">Mode: </span>
              {robot.robotMode || "—"}
            </p>

            <p>
              <span className="font-bold text-slate-900">Last Command: </span>
              <span className="text-cyan-600 font-semibold">
                {robot.lastCommand}
              </span>
            </p>
          </div>
        </div>

        {/* Movement Controls */}
        <div className="mb-6">
          <h3 className="text-xl font-bold text-center text-slate-800 mb-6">
            Movement Controls
          </h3>

          <div className="flex flex-col items-center gap-3">
            <button
              onClick={() => sendCommand(robotId, "FORWARD")}
              disabled={robot.sending}
              className="w-36 bg-cyan-500 hover:bg-cyan-600 disabled:opacity-50 text-white px-5 py-3 rounded-xl transition"
            >
              ↑ Forward
            </button>

            <div className="flex flex-wrap justify-center gap-3">
              <button
                onClick={() => sendCommand(robotId, "LEFT")}
                disabled={robot.sending}
                className="bg-cyan-500 hover:bg-cyan-600 disabled:opacity-50 text-white px-5 py-3 rounded-xl transition"
              >
                ← Left
              </button>

              <button
                onClick={() => sendCommand(robotId, "STOP")}
                disabled={robot.sending}
                className="bg-red-500 hover:bg-red-600 disabled:opacity-50 text-white px-5 py-3 rounded-xl transition"
              >
                ■ Stop
              </button>

              <button
                onClick={() => sendCommand(robotId, "RIGHT")}
                disabled={robot.sending}
                className="bg-cyan-500 hover:bg-cyan-600 disabled:opacity-50 text-white px-5 py-3 rounded-xl transition"
              >
                Right →
              </button>
            </div>

            <button
              onClick={() => sendCommand(robotId, "BACKWARD")}
              disabled={robot.sending}
              className="w-36 bg-cyan-500 hover:bg-cyan-600 disabled:opacity-50 text-white px-5 py-3 rounded-xl transition"
            >
              ↓ Backward
            </button>
          </div>
        </div>

        {/* Command History */}
        <div className="border-t border-slate-200 pt-5">
          <h3 className="text-xl font-bold text-slate-800 mb-4">
            Command History
          </h3>

          {robot.commandHistory.length === 0 ? (
            <p className="text-gray-500">No commands sent yet.</p>
          ) : (
            <div className="space-y-3 max-h-56 overflow-y-auto">
              {robot.commandHistory.map((item, index) => (
                <div
                  key={`${item.time}-${item.command}-${index}`}
                  className="flex justify-between gap-4 border-b border-gray-200 pb-2"
                >
                  <span className="font-semibold text-cyan-600">
                    {item.command}
                  </span>

                  <span className="text-gray-500 text-sm">
                    {item.time}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    );
  };

  return (
    <div className="min-h-screen bg-slate-100">
      <Navbar />

      <main className="max-w-7xl mx-auto p-6 md:p-8">
        <h1 className="text-4xl font-bold text-slate-800 mb-2">
          Robot Control
        </h1>

        <p className="text-gray-600 mb-8">
          Phase 1 — Independent Wi-Fi Communication with Two ESP32 Robots
        </p>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {ROBOT_IDS.map((robotId) => renderRobotPanel(robotId))}
        </div>
      </main>
    </div>
  );
}

export default RobotControl;

