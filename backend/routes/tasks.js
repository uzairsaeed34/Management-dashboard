const express = require("express");
const router = express.Router();
const {
  getTasks, getTask, createTask, updateTask, deleteTask,
  startTimer, stopTimer, reorderTasks,
} = require("../controllers/taskController");
const { protect, authorize } = require("../middleware/auth");

router.use(protect);
router.put("/reorder", authorize("admin"), reorderTasks);
router.route("/").get(getTasks).post(authorize("admin"), createTask);
router.route("/:id").get(getTask).put(updateTask).delete(authorize("admin"), deleteTask);
router.post("/:id/timer/start", startTimer);
router.post("/:id/timer/stop", stopTimer);

module.exports = router;
