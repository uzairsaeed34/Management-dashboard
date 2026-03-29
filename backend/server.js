require("dotenv").config();
const express = require("express");
const cors = require("cors");
const morgan = require("morgan");
// Removed mongoose connectDB
const { errorHandler } = require("./middleware/errorHandler");

// Prisma client is instantiated via controllers requiring db.js

const app = express();

// Middleware
app.use(cors({ origin: process.env.CLIENT_URL || "*", credentials: true }));
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));
if (process.env.NODE_ENV === "development") app.use(morgan("dev"));

// Health check
app.get("/api/health", (req, res) => {
  res.json({ success: true, message: "PE Manager API is running 🚀", timestamp: new Date() });
});

// Routes
app.use("/api/auth", require("./routes/auth"));
app.use("/api/users", require("./routes/users"));
app.use("/api/projects", require("./routes/projects"));
app.use("/api/tasks", require("./routes/tasks"));
app.use("/api/vendors", require("./routes/vendors"));
app.use("/api/support-logs", require("./routes/supportLogs"));
app.use("/api/dashboard", require("./routes/dashboard"));

// 404 handler
app.use((req, res) => {
  res.status(404).json({ success: false, message: `Route ${req.originalUrl} not found` });
});

// Global error handler
app.use(errorHandler);

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`\n🚀 Server running on port ${PORT} [${process.env.NODE_ENV || "development"}]`);
  console.log(`📡 API: http://localhost:${PORT}/api/health\n`);
});

module.exports = app;
