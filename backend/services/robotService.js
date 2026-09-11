// ======================================
// Robot Communication Service
// ======================================

// This service will be responsible for
// communicating with the ESP32.
//
// Phase 1:
// --------
// Simply logs the command.
//
// Future:
// -------
// Send commands to ESP32 over Wi-Fi.

const sendCommandToRobot = async (command) => {

  try {

    console.log("=================================");
    console.log("Sending Command to Robot");
    console.log("Command:", command);
    console.log("=================================");

    // Future code:
    //
    // await axios.post(
    //   "http://ESP32_IP_ADDRESS/command",
    //   { command }
    // );

    return {
      success: true,
      message: `Command '${command}' sent successfully.`,
    };

  } catch (error) {

    return {
      success: false,
      message: error.message,
    };

  }
};

module.exports = {
  sendCommandToRobot,
};