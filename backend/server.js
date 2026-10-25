require("dotenv").config();

const express = require("express");
const cors = require("cors");
const connectDB = require("./config/db");
const harpRoutes = require("./routes/harpRoutes");

connectDB();

const app = express();

// ===========================
// Middleware
// ===========================

app.use(cors());
app.use(express.json());

// ===========================
// Static folder
// ===========================

app.use("/uploads", express.static("uploads"));

// ===========================
// Existing Routes
// ===========================

app.use(
  "/api/projects",
  require("./routes/projectRoutes")
);

app.use(
  "/api/path",
  require("./routes/pathRoutes")
);

app.use(
  "/api/view",
  require("./routes/viewRoutes")
);

app.use(
  "/api/auth",
  require("./routes/authRoutes")
);

// ===========================
// Robot Communication
// ===========================

app.use(
  "/api/robot",
  require("./routes/robotRoutes")
);

app.use("/api/harp", harpRoutes);

// ===========================
// Sensor Communication
// ===========================

app.use(
  "/api/sensors",
  require("./routes/sensorRoutes")
);

// ===========================
// Coverage
// ===========================

app.use(
  "/api/coverage",
  require("./routes/coverageRoutes")
);

// ===========================
// Test Route
// ===========================

app.get("/", (req, res) => {
  res.send("Backend is running");
});

// ===========================
// Start Server
// ===========================

const PORT =
  process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(
    `Server running on port ${PORT}`
  );
});