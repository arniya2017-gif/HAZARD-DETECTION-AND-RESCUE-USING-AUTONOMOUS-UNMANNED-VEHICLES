import { useState } from "react";

function RobotControl() {
  const [status, setStatus] = useState("Connected");
  const [lastCommand, setLastCommand] = useState("STOP");
  const [loading, setLoading] = useState(false);

  const sendCommand = async (command) => {
    try {
      setLoading(true);

      const response = await fetch(
        "http://localhost:5000/api/robot/send-command",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            command: command,
          }),
        }
      );

      const data = await response.json();

      if (data.success) {
        setLastCommand(command);
        setStatus(data.simulation ? "Simulation" : "Connected");
      } else {
        setStatus("Error");
      }

    } catch (error) {
      console.error("Robot command error:", error);
      setStatus("Disconnected");
    } finally {
      setLoading(false);
    }
  };


  return (
    <div className="bg-white rounded-2xl shadow-lg p-8 border border-slate-200">

      <h2 className="text-2xl font-bold text-cyan-600 mb-2">
        Robot Control
      </h2>

      <p className="text-gray-600 mb-6">
        Control the connected ESP32 robot remotely.
      </p>


      {/* STATUS */}

      <div className="flex items-center gap-2 mb-6">

        <div
          className={`w-3 h-3 rounded-full ${
            status === "Connected"
              ? "bg-green-500"
              : status === "Simulation"
              ? "bg-yellow-500"
              : "bg-red-500"
          }`}
        ></div>

        <span className="text-sm font-medium text-gray-700">
          {status}
        </span>

      </div>


      {/* CONTROL PAD */}

      <div className="flex flex-col items-center gap-3">

        {/* FORWARD */}

        <button
          onClick={() => sendCommand("FORWARD")}
          disabled={loading}
          className="w-32 px-5 py-3 bg-cyan-500 text-white rounded-xl hover:bg-cyan-600 transition disabled:opacity-50"
        >
          ▲ Forward
        </button>


        {/* LEFT / STOP / RIGHT */}

        <div className="flex gap-3">

          <button
            onClick={() => sendCommand("LEFT")}
            disabled={loading}
            className="w-24 px-4 py-3 bg-slate-700 text-white rounded-xl hover:bg-slate-800 transition disabled:opacity-50"
          >
            ◀ Left
          </button>


          <button
            onClick={() => sendCommand("STOP")}
            disabled={loading}
            className="w-24 px-4 py-3 bg-red-500 text-white rounded-xl hover:bg-red-600 transition disabled:opacity-50"
          >
            ■ Stop
          </button>


          <button
            onClick={() => sendCommand("RIGHT")}
            disabled={loading}
            className="w-24 px-4 py-3 bg-slate-700 text-white rounded-xl hover:bg-slate-800 transition disabled:opacity-50"
          >
            Right ▶
          </button>

        </div>


        {/* BACKWARD */}

        <button
          onClick={() => sendCommand("BACKWARD")}
          disabled={loading}
          className="w-32 px-5 py-3 bg-cyan-500 text-white rounded-xl hover:bg-cyan-600 transition disabled:opacity-50"
        >
          ▼ Backward
        </button>

      </div>


      {/* LAST COMMAND */}

      <div className="mt-6 text-center">

        <p className="text-sm text-gray-500">
          Last Command
        </p>

        <p className="font-bold text-slate-800">
          {lastCommand}
        </p>

      </div>

    </div>
  );
}

export default RobotControl;