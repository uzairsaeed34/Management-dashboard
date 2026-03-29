const prisma = require("../config/db");
const { asyncHandler } = require("../middleware/errorHandler");

// @desc    Get dashboard summary
// @route   GET /api/dashboard
// @access  Private
const getDashboard = asyncHandler(async (req, res) => {
  const isAdmin = req.user.role === "admin";
  const userId = req.user._id || req.user.id;

  // Build base filters
  const taskFilter = isAdmin ? {} : { assignedToId: userId };
  const projectFilter = isAdmin ? {} : { assignedPEs: { some: { id: userId } } };

  const [
    totalTasks,
    tasksByStatus,
    tasksByPriority,
    totalProjects,
    projectsByStatus,
    totalVendors,
    vendorsByStatus,
    totalSupportLogs,
    recentTasksDB
  ] = await Promise.all([
    prisma.task.count({ where: taskFilter }),

    prisma.task.groupBy({
      by: ['status'],
      where: taskFilter,
      _count: { status: true },
    }),

    prisma.task.groupBy({
      by: ['priority'],
      where: taskFilter,
      _count: { priority: true },
    }),

    prisma.project.count({ where: projectFilter }),

    prisma.project.groupBy({
      by: ['status'],
      where: projectFilter,
      _count: { status: true },
    }),

    prisma.vendor.count(),

    prisma.vendor.groupBy({
      by: ['status'],
      _count: { status: true },
    }),

    prisma.supportLog.count({ where: isAdmin ? {} : { peId: userId } }),

    prisma.task.findMany({
      where: taskFilter,
      include: {
        project: { select: { id: true, name: true, color: true } },
        assignedTo: { select: { id: true, name: true } }
      },
      orderBy: { createdAt: "desc" },
      take: 5
    })
  ]);

  // Handle workloadPerPE
  let workloadPerPE = [];
  if (isAdmin) {
    const tasksForWorkload = await prisma.task.findMany({
      select: {
        assignedToId: true,
        status: true,
        assignedTo: { select: { name: true } }
      }
    });

    const userStatsMap = {};
    
    tasksForWorkload.forEach(t => {
      const uId = t.assignedToId || 'unassigned';
      if (!userStatsMap[uId]) {
        userStatsMap[uId] = {
           _id: t.assignedToId,
           name: t.assignedTo ? t.assignedTo.name : 'Unassigned',
           total: 0,
           pending: 0,
           in_progress: 0,
           completed: 0
        };
      }
      
      userStatsMap[uId].total++;
      if (t.status === 'pending') userStatsMap[uId].pending++;
      else if (t.status === 'in_progress') userStatsMap[uId].in_progress++;
      else if (t.status === 'completed') userStatsMap[uId].completed++;
    });

    workloadPerPE = Object.values(userStatsMap).sort((a, b) => b.total - a.total);
  }

  // Handle overdue tasks count
  const overdueTasksCount = await prisma.task.count({
    where: {
      ...taskFilter,
      dueDate: { lt: new Date() },
      status: { not: "completed" },
    }
  });

  // Normalize aggregated grouped queries to object forms
  const normalize = (arr, groupField, countField) => {
    const obj = {};
    arr.forEach(item => {
      if (item[groupField]) {
        obj[item[groupField]] = item[countField][groupField];
      }
    });
    return obj;
  };

  const recentTasks = recentTasksDB.map(t => ({
    ...t,
    _id: t.id,
    project: t.project ? { ...t.project, _id: t.project.id } : t.projectId,
    assignedTo: t.assignedTo ? { ...t.assignedTo, _id: t.assignedTo.id } : t.assignedToId
  }));

  res.status(200).json({
    success: true,
    dashboard: {
      tasks: {
        total: totalTasks,
        byStatus: normalize(tasksByStatus, 'status', '_count'),
        byPriority: normalize(tasksByPriority, 'priority', '_count'),
        overdue: overdueTasksCount,
      },
      projects: {
        total: totalProjects,
        byStatus: normalize(projectsByStatus, 'status', '_count'),
      },
      vendors: {
        total: totalVendors,
        byStatus: normalize(vendorsByStatus, 'status', '_count'),
      },
      supportLogs: {
        total: totalSupportLogs,
      },
      recentTasks,
      workloadPerPE,
    },
  });
});

module.exports = { getDashboard };
