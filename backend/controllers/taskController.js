const prisma = require("../config/db");
const { asyncHandler } = require("../middleware/errorHandler");

// Helper map to frontend spec
const mapTaskForFrontend = (task) => {
  const t = {
    ...task,
    _id: task.id,
    project: task.project ? { ...task.project, _id: task.project.id } : task.projectId,
    assignedTo: task.assignedTo ? { ...task.assignedTo, _id: task.assignedTo.id } : task.assignedToId,
    createdBy: task.createdBy ? { ...task.createdBy, _id: task.createdBy.id } : task.createdById,
  };
  
  if (task.tags) {
    t.tags = task.tags.map(tag => tag.name);
  }
  
  if (task.timeLogs) {
    t.timeLogs = task.timeLogs.map(log => ({ ...log, _id: log.id }));
  }

  // Virtual: isOverdue
  if (t.dueDate && t.status !== "completed") {
    t.isOverdue = new Date() > new Date(t.dueDate);
  } else {
    t.isOverdue = false;
  }

  return t;
};

// @desc    Get all tasks
// @route   GET /api/tasks
// @access  Private
const getTasks = asyncHandler(async (req, res) => {
  const { project, status, priority, taskType, assignedTo, search, sortBy } = req.query;
  const userId = req.user._id || req.user.id;

  let where = {};

  if (req.user.role === "pe") {
    where.assignedToId = userId;
  } else {
    if (assignedTo) where.assignedToId = assignedTo;
  }

  if (project) where.projectId = project;
  if (status) where.status = status;
  if (priority) where.priority = priority;
  if (taskType) where.taskType = taskType;
  if (search) {
    where.title = { contains: search };
  }

  const sortOptions = {
    newest: { createdAt: "desc" },
    oldest: { createdAt: "asc" },
    dueDate: { dueDate: "asc" },
    priority: { priority: "desc" },
    position: { position: "asc" },
  };

  const orderBy = sortOptions[sortBy] || { createdAt: "desc" };

  const tasksQuery = await prisma.task.findMany({
    where,
    include: {
      project: { select: { id: true, name: true, color: true } },
      assignedTo: { select: { id: true, name: true, email: true } },
      createdBy: { select: { id: true, name: true, email: true } },
      tags: true,
    },
    orderBy,
  });

  const tasks = tasksQuery.map(mapTaskForFrontend);
  res.status(200).json({ success: true, count: tasks.length, tasks });
});

// @desc    Get single task
// @route   GET /api/tasks/:id
// @access  Private
const getTask = asyncHandler(async (req, res) => {
  const taskQuery = await prisma.task.findUnique({
    where: { id: req.params.id },
    include: {
      project: { select: { id: true, name: true, color: true } },
      assignedTo: { select: { id: true, name: true, email: true } },
      createdBy: { select: { id: true, name: true, email: true } },
      tags: true,
      timeLogs: true,
    },
  });

  if (!taskQuery) {
    return res.status(404).json({ success: false, message: "Task not found." });
  }

  res.status(200).json({ success: true, task: mapTaskForFrontend(taskQuery) });
});

// @desc    Create task
// @route   POST /api/tasks
// @access  Admin
const createTask = asyncHandler(async (req, res) => {
  const userId = req.user._id || req.user.id;
  const { title, description, project, assignedTo, taskType, priority, status, startDate, dueDate, estimatedTime, position, tags } = req.body;

  let taskData = {
    title,
    description,
    projectId: project,
    assignedToId: assignedTo || null,
    createdById: userId,
    taskType,
    priority: priority || "medium",
    status: status || "pending",
    estimatedTime: estimatedTime ? Number(estimatedTime) : 0,
    position: position ? Number(position) : 0,
  };

  if (startDate) taskData.startDate = new Date(startDate);
  if (dueDate) taskData.dueDate = new Date(dueDate);

  if (tags && Array.isArray(tags)) {
    taskData.tags = {
      create: tags.map(tag => ({ name: tag }))
    };
  }

  const taskQuery = await prisma.task.create({
    data: taskData,
    include: {
      project: { select: { id: true, name: true, color: true } },
      assignedTo: { select: { id: true, name: true, email: true } },
      createdBy: { select: { id: true, name: true, email: true } },
      tags: true,
      timeLogs: true,
    },
  });

  res.status(201).json({ success: true, task: mapTaskForFrontend(taskQuery) });
});

// @desc    Update task
// @route   PUT /api/tasks/:id
// @access  Private (PE can update their own tasks)
const updateTask = asyncHandler(async (req, res) => {
  const userId = req.user._id || req.user.id;
  const taskId = req.params.id;

  const existing = await prisma.task.findUnique({ where: { id: taskId } });
  if (!existing) {
    return res.status(404).json({ success: false, message: "Task not found." });
  }

  if (req.user.role === "pe" && existing.assignedToId !== userId) {
    return res.status(403).json({ success: false, message: "Not authorized to update this task." });
  }

  const { project, assignedTo, tags, ...restData } = req.body;
  let updateData = { ...restData };

  if (project) updateData.projectId = project;
  if (assignedTo !== undefined) updateData.assignedToId = assignedTo;

  if (restData.startDate) updateData.startDate = new Date(restData.startDate);
  if (restData.dueDate) updateData.dueDate = new Date(restData.dueDate);

  if (restData.status === "completed" && existing.status !== "completed") {
    updateData.completedAt = new Date();
    updateData.timerActive = false;
    updateData.timerStartedAt = null;
  }

  if (tags !== undefined && Array.isArray(tags)) {
    // Delete old tags and create new ones
    updateData.tags = {
      deleteMany: {},
      create: tags.map(tag => ({ name: tag }))
    };
  }

  const taskQuery = await prisma.task.update({
    where: { id: taskId },
    data: updateData,
    include: {
      project: { select: { id: true, name: true, color: true } },
      assignedTo: { select: { id: true, name: true, email: true } },
      createdBy: { select: { id: true, name: true, email: true } },
      tags: true,
      timeLogs: true,
    },
  });

  res.status(200).json({ success: true, task: mapTaskForFrontend(taskQuery) });
});

// @desc    Delete task
// @route   DELETE /api/tasks/:id
// @access  Admin
const deleteTask = asyncHandler(async (req, res) => {
  try {
    await prisma.task.delete({ where: { id: req.params.id } });
    res.status(200).json({ success: true, message: "Task deleted successfully." });
  } catch (error) {
    if (error.code === 'P2025') {
      return res.status(404).json({ success: false, message: "Task not found." });
    }
    throw error;
  }
});

// @desc    Start timer for a task
// @route   POST /api/tasks/:id/timer/start
// @access  Private
const startTimer = asyncHandler(async (req, res) => {
  const taskId = req.params.id;
  const existing = await prisma.task.findUnique({ where: { id: taskId } });

  if (!existing) {
    return res.status(404).json({ success: false, message: "Task not found." });
  }

  if (existing.timerActive) {
    return res.status(400).json({ success: false, message: "Timer is already running." });
  }

  const updateData = {
    timerActive: true,
    timerStartedAt: new Date()
  };

  if (existing.status === "pending") updateData.status = "in_progress";

  const taskQuery = await prisma.task.update({
    where: { id: taskId },
    data: updateData,
    include: { tags: true, timeLogs: true }
  });

  res.status(200).json({ success: true, task: mapTaskForFrontend(taskQuery), message: "Timer started." });
});

// @desc    Stop timer for a task
// @route   POST /api/tasks/:id/timer/stop
// @access  Private
const stopTimer = asyncHandler(async (req, res) => {
  const userId = req.user._id || req.user.id;
  const taskId = req.params.id;
  const existing = await prisma.task.findUnique({ where: { id: taskId } });

  if (!existing) {
    return res.status(404).json({ success: false, message: "Task not found." });
  }

  if (!existing.timerActive) {
    return res.status(400).json({ success: false, message: "Timer is not running." });
  }

  const now = new Date();
  const durationMs = now - new Date(existing.timerStartedAt);
  const durationMinutes = Math.max(0, Math.round(durationMs / 60000));

  await prisma.timeLog.create({
    data: {
      taskId,
      startTime: existing.timerStartedAt,
      endTime: now,
      duration: durationMinutes,
      loggedById: userId,
    }
  });

  const taskQuery = await prisma.task.update({
    where: { id: taskId },
    data: {
      actualTime: { increment: durationMinutes },
      timerActive: false,
      timerStartedAt: null
    },
    include: { tags: true, timeLogs: true }
  });

  res.status(200).json({
    success: true,
    task: mapTaskForFrontend(taskQuery),
    sessionDuration: durationMinutes,
    message: "Timer stopped.",
  });
});

// @desc    Update task positions
// @route   PUT /api/tasks/reorder
// @access  Admin
const reorderTasks = asyncHandler(async (req, res) => {
  const { tasks } = req.body; 

  if (!Array.isArray(tasks)) {
    return res.status(400).json({ success: false, message: "Tasks array is required." });
  }

  const ops = tasks.map(({ _id, position, status }) => {
    let updateData = { position: Number(position) };
    if (status) updateData.status = status;
    return prisma.task.update({
      where: { id: _id },
      data: updateData
    });
  });

  await prisma.$transaction(ops);

  res.status(200).json({ success: true, message: "Tasks reordered successfully." });
});

module.exports = {
  getTasks,
  getTask,
  createTask,
  updateTask,
  deleteTask,
  startTimer,
  stopTimer,
  reorderTasks,
};
