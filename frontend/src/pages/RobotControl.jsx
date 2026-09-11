import { useEffect, useState } from "react";
import axios from "axios";
import Navbar from "../components/Navbar";

function RobotControl() {
  const [status, setStatus] = useState("Checking...");
  const [robotMode, setRobotMode] = useState("");
  const [lastCommand, setLastCommand] = useState("STOP");

  // NEW
  const [commandHistory, setCommandHistory] = useState([]);

  // ===================================
  // Fetch Robot Status
  // ===================================
  const fetchStatus = async () => {
    try {
      const res = await axios.get(
        "http://localhost:5000/api/robot/status"
      );

      setStatus(
        res.data.robotStatus.connected
          ? "Connected"
          : "Disconnected"
      );

      setRobotMode(res.data.robotStatus.mode);

      setLastCommand(
        res.data.robotStatus.lastCommand
      );
    } catch (err) {
      console.log(err);
      setStatus("Backend Offline");
    }
  };

  useEffect(() => {
    fetchStatus();
  }, []);

  // ===================================
  // Connect Robot
  // ===================================
  const connectRobot = async () => {
    try {
      const res = await axios.get(
        "http://localhost:5000/api/robot/connect"
      );

      alert(res.data.message);

      setStatus(
        res.data.robotStatus.connected
          ? "Connected"
          : "Disconnected"
      );

      setRobotMode(
        res.data.robotStatus.mode
      );
    } catch (err) {
      console.log(err);
      alert("Connection failed");
    }
  };

  // ===================================
  // Send Robot Command
  // ===================================
  const sendCommand = async (command) => {
    try {
      const res = await axios.post(
        "http://localhost:5000/api/robot/send-command",
        {
          command,
        }
      );

      setLastCommand(command);

      setRobotMode(
        res.data.robotStatus.mode
      );

      setStatus(
        res.data.robotStatus.connected
          ? "Connected"
          : "Disconnected"
      );

      // NEW: Add command to history
      setCommandHistory((prev) => [
        {
          command,
          time: new Date().toLocaleTimeString(),
        },
        ...prev,
      ]);

    } catch (err) {
      console.log(err);
      alert("Failed to send command");
    }
  };

  return (
    <div className="min-h-screen bg-slate-100">
      <Navbar />

      <div className="max-w-5xl mx-auto p-8">

        <h1 className="text-4xl font-bold text-slate-800 mb-2">
          Robot Control
        </h1>

        <p className="text-gray-600 mb-8">
          Phase 1 — Wi-Fi Communication with ESP32
        </p>

        <div className="flex justify-end mb-6">
          <button
            onClick={connectRobot}
            className="bg-green-600 hover:bg-green-700 text-white px-6 py-3 rounded-xl font-semibold transition"
          >
            Connect Robot
          </button>
        </div>

        {/* =========================
            ROBOT STATUS
        ========================== */}

        <div className="bg-white rounded-2xl shadow-lg p-6 mb-8">

          <h2 className="text-xl font-bold text-cyan-600 mb-4">
            Robot Status
          </h2>

          <div className="space-y-3 text-lg text-slate-800">

            <p>
              <span className="font-bold text-slate-900">
                Connection:
              </span>{" "}
              <span className="text-slate-700">
                {status}
              </span>
            </p>

            <p>
              <span className="font-bold text-slate-900">
                Mode:
              </span>{" "}
              <span className="text-slate-700">
                {robotMode}
              </span>
            </p>

            <p>
              <span className="font-bold text-slate-900">
                Last Command:
              </span>{" "}
              <span className="text-cyan-600 font-semibold">
                {lastCommand}
              </span>
            </p>

          </div>

        </div>

        {/* =========================
            MOVEMENT CONTROLS
        ========================== */}

        <div className="bg-white rounded-2xl shadow-lg p-8">

          <h2 className="text-2xl font-bold text-center mb-8 text-slate-800">
            Movement Controls
          </h2>

          <div className="flex flex-col items-center gap-4">

            <button
              onClick={() => sendCommand("FORWARD")}
              className="bg-cyan-500 text-white px-8 py-3 rounded-xl hover:bg-cyan-600 transition"
            >
              ↑ Forward
            </button>

            <div className="flex gap-5">

              <button
                onClick={() => sendCommand("LEFT")}
                className="bg-cyan-500 text-white px-8 py-3 rounded-xl hover:bg-cyan-600 transition"
              >
                ← Left
              </button>

              <button
                onClick={() => sendCommand("STOP")}
                className="bg-red-500 text-white px-8 py-3 rounded-xl hover:bg-red-600 transition"
              >
                ■ Stop
              </button>

              <button
                onClick={() => sendCommand("RIGHT")}
                className="bg-cyan-500 text-white px-8 py-3 rounded-xl hover:bg-cyan-600 transition"
              >
                Right →
              </button>

            </div>

            <button
              onClick={() => sendCommand("BACKWARD")}
              className="bg-cyan-500 text-white px-8 py-3 rounded-xl hover:bg-cyan-600 transition"
            >
              ↓ Backward
            </button>

          </div>

        </div>

        {/* =========================
            COMMAND HISTORY
        ========================== */}

        <div className="bg-white rounded-2xl shadow-lg p-8 mt-8">

          <h2 className="text-2xl font-bold text-slate-800 mb-6">
            Command History
          </h2>

          {commandHistory.length === 0 ? (

            <p className="text-gray-500">
              No commands sent yet.
            </p>

          ) : (

            <div className="space-y-3">

              {commandHistory.map((item, index) => (

                <div
                  key={index}
                  className="flex justify-between border-b border-gray-200 pb-2"
                >

                  <span className="font-semibold text-cyan-600">
                    {item.command}
                  </span>

                  <span className="text-gray-500">
                    {item.time}
                  </span>

                </div>

              ))}

            </div>

          )}

        </div>

      </div>
    </div>
  );
}

export default RobotControl;