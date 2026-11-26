
const mongoose = require("mongoose");

const projectSchema = new mongoose.Schema({

  // =================================================
  // USER
  // =================================================

  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },

  // =================================================
  // PROJECT NAME
  // =================================================

  projectName: {
    type: String,
    required: true,
  },

  // =================================================
  // GRID
  // =================================================

  grid: {
    type: Array,
    required: true,
  },

  // =================================================
  // ACTUAL AREA DIMENSIONS
  // =================================================

  actualLength: {
    type: Number,
    default: null,
  },

  actualWidth: {
    type: Number,
    default: null,
  },

  // =================================================
  // HAZARDS
  // =================================================

  hazards: {
    type: Array,
    default: [],
  },

  // =================================================
  // OBSTACLES
  // =================================================

  obstacles: {
    type: Array,
    default: [],
  },

  // =================================================
  // ROBOT POSITION — LEGACY COMPATIBILITY
  // =================================================

  robotPosition: {
    type: Array,
    default: [],
  },

  robotHeading: {
    type: String,
    enum: ["NORTH", "EAST", "SOUTH", "WEST"],
    default: "NORTH",
  },

  // =================================================
  // INDIVIDUAL ROBOT POSITIONS
  // =================================================

  robotPositions: {
    R1: {
      type: Array,
      default: [],
    },
    R2: {
      type: Array,
      default: [],
    },
  },

  // =================================================
  // ORIGINAL STARTING POSITIONS — HOME CELLS
  // =================================================

  robotStartPositions: {
    R1: {
      type: Array,
      default: [],
    },
    R2: {
      type: Array,
      default: [],
    },
  },

  // =================================================
  // INDIVIDUAL ROBOT HEADINGS
  // =================================================

  robotHeadings: {
    R1: {
      type: String,
      enum: ["NORTH", "EAST", "SOUTH", "WEST"],
      default: "NORTH",
    },
    R2: {
      type: String,
      enum: ["NORTH", "EAST", "SOUTH", "WEST"],
      default: "NORTH",
    },
  },

  // =================================================
  // LATEST SENSOR DATA
  // =================================================

  sensorData: {
    ultrasonic: {
      type: Number,
      default: null,
    },
    gas: {
      type: Number,
      default: null,
    },
    temperature: {
      type: Number,
      default: null,
    },
    humidity: {
      type: Number,
      default: null,
    },
  },

  // =================================================
  // SENSOR READINGS RECORDED AT EACH MAP CELL
  // =================================================

  cellSensorReadings: {
    type: [
      {
        row: {
          type: Number,
          required: true,
        },
        col: {
          type: Number,
          required: true,
        },
        robotId: {
          type: String,
          enum: ["R1", "R2"],
          default: "R1",
        },
        ultrasonic: {
          type: Number,
          default: null,
        },
        gas: {
          type: Number,
          default: null,
        },
        temperature: {
          type: Number,
          default: null,
        },
        humidity: {
          type: Number,
          default: null,
        },
        recordedAt: {
          type: Date,
          default: Date.now,
        },
      },
    ],
    default: [],
  },

  // =================================================
  // THUMBNAIL
  // =================================================

  thumbnail: {
    type: String,
    default: "",
  },

  // =================================================
  // PATH
  // =================================================

  path: {
    type: Array,
    default: [],
  },

  // =================================================
  // AI EXPLANATION
  // =================================================

  explanation: {
    type: String,
    default: "",
  },

  // =================================================
  // START
  // =================================================

  start: {
    type: Array,
    default: [],
  },

  // =================================================
  // END
  // =================================================

  end: {
    type: Array,
    default: [],
  },

  // =================================================
  // CREATED AT
  // =================================================

  createdAt: {
    type: Date,
    default: Date.now,
  },

});

module.exports = mongoose.model("Project", projectSchema);
