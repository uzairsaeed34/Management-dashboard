const prisma = require("../config/db");
const { asyncHandler } = require("../middleware/errorHandler");

// Helper to map populated fields for frontend
const mapProjectForFrontend = (project) => {
  const mapped = {
    ...project,
    _id: project.id,
    createdBy: project.createdBy ? { ...project.createdBy, _id: project.createdBy.id } : project.createdById,
  };
  
  if (project.assignedPEs) {
    mapped.assignedPEs = project.assignedPEs.map(pe => ({ ...pe, _id: pe.id }));
  }

  // Virtuals
  const totalScope = project.initialScope + project.additionalScope;
  mapped.totalScope = totalScope;
  mapped.remainingScope = Math.max(0, totalScope - project.completedScope);
  mapped.completionPercentage = totalScope === 0 ? 0 : Math.min(100, Math.round((project.completedScope / totalScope) * 100));

  return mapped;
};

// @desc    Get all projects
// @route   GET /api/projects
// @access  Private
const getProjects = asyncHandler(async (req, res) => {
  const { status, search } = req.query;
  const userId = req.user._id || req.user.id;

  let where = {};

  // PEs only see projects assigned to them
  if (req.user.role === "pe") {
    where.assignedPEs = {
      some: { id: userId }
    };
  }

  if (status) where.status = status;
  if (search) {
    where.name = { contains: search };
  }

  const projectsQuery = await prisma.project.findMany({
    where,
    include: {
      createdBy: { select: { id: true, name: true, email: true } },
      assignedPEs: { select: { id: true, name: true, email: true } },
      tasks: { select: { status: true } },
      _count: {
        select: { vendors: true }
      }
    },
    orderBy: { createdAt: "desc" },
  });

  const enriched = projectsQuery.map((project) => {
    const p = mapProjectForFrontend(project);
    
    const taskSummary = { pending: 0, in_progress: 0, completed: 0, total: 0 };
    project.tasks.forEach(t => {
      if (taskSummary[t.status] !== undefined) {
        taskSummary[t.status]++;
      }
      taskSummary.total++;
    });

    p.taskSummary = taskSummary;
    p.vendorCount = project._count.vendors;
    delete p.tasks; // Dont send raw tasks array
    delete p._count;

    return p;
  });

  res.status(200).json({ success: true, count: enriched.length, projects: enriched });
});

// @desc    Get single project
// @route   GET /api/projects/:id
// @access  Private
const getProject = asyncHandler(async (req, res) => {
  const projectQuery = await prisma.project.findUnique({
    where: { id: req.params.id },
    include: {
      createdBy: { select: { id: true, name: true, email: true } },
      assignedPEs: { select: { id: true, name: true, email: true } },
    },
  });

  if (!projectQuery) {
    return res.status(404).json({ success: false, message: "Project not found." });
  }

  res.status(200).json({ success: true, project: mapProjectForFrontend(projectQuery) });
});

// @desc    Create project
// @route   POST /api/projects
// @access  Admin
const createProject = asyncHandler(async (req, res) => {
  const userId = req.user._id || req.user.id;
  const { name, clientName, description, status, initialScope, additionalScope, completedScope, color, startDate, endDate, assignedPEs } = req.body;

  let projectData = {
    name,
    clientName,
    description,
    status: status || "active",
    initialScope: initialScope || 0,
    additionalScope: additionalScope || 0,
    completedScope: completedScope || 0,
    color,
    createdById: userId,
  };

  if (startDate) projectData.startDate = new Date(startDate);
  if (endDate) projectData.endDate = new Date(endDate);

  if (assignedPEs && Array.isArray(assignedPEs)) {
    projectData.assignedPEs = {
      connect: assignedPEs.map(id => ({ id }))
    };
  }

  const projectQuery = await prisma.project.create({
    data: projectData,
    include: {
      createdBy: { select: { id: true, name: true, email: true } },
      assignedPEs: { select: { id: true, name: true, email: true } },
    },
  });

  res.status(201).json({ success: true, project: mapProjectForFrontend(projectQuery) });
});

// @desc    Update project
// @route   PUT /api/projects/:id
// @access  Admin
const updateProject = asyncHandler(async (req, res) => {
  const { assignedPEs, ...restData } = req.body;
  
  let updateData = { ...restData };

  if (restData.startDate) updateData.startDate = new Date(restData.startDate);
  if (restData.endDate) updateData.endDate = new Date(restData.endDate);

  if (assignedPEs && Array.isArray(assignedPEs)) {
    updateData.assignedPEs = {
      set: assignedPEs.map(id => ({ id }))
    };
  }

  try {
    const projectQuery = await prisma.project.update({
      where: { id: req.params.id },
      data: updateData,
      include: {
        createdBy: { select: { id: true, name: true, email: true } },
        assignedPEs: { select: { id: true, name: true, email: true } },
      },
    });

    res.status(200).json({ success: true, project: mapProjectForFrontend(projectQuery) });
  } catch (error) {
    if (error.code === 'P2025') {
      return res.status(404).json({ success: false, message: "Project not found." });
    }
    throw error;
  }
});

// @desc    Delete project
// @route   DELETE /api/projects/:id
// @access  Admin
const deleteProject = asyncHandler(async (req, res) => {
  try {
    await prisma.project.delete({
      where: { id: req.params.id }
    });
    res.status(200).json({ success: true, message: "Project deleted successfully." });
  } catch (error) {
    if (error.code === 'P2025') {
      return res.status(404).json({ success: false, message: "Project not found." });
    }
    throw error;
  }
});

// @desc    Get project stats
// @route   GET /api/projects/:id/stats
// @access  Private
const getProjectStats = asyncHandler(async (req, res) => {
  const projectId = req.params.id;
  
  const projectQuery = await prisma.project.findUnique({
    where: { id: projectId }
  });

  if (!projectQuery) {
    return res.status(404).json({ success: false, message: "Project not found." });
  }

  const [tasks, vendors] = await Promise.all([
    prisma.task.findMany({ where: { projectId } }),
    prisma.vendor.findMany({ where: { projectId } }),
  ]);

  const tasksByStatus = { pending: 0, in_progress: 0, completed: 0 };
  const tasksByPriority = { high: 0, medium: 0, low: 0 };
  
  tasks.forEach((t) => {
    if (tasksByStatus[t.status] !== undefined) tasksByStatus[t.status]++;
    if (tasksByPriority[t.priority] !== undefined) tasksByPriority[t.priority]++;
  });

  const vendorsByStatus = {
    pending: vendors.filter((v) => v.status === "pending").length,
    completed: vendors.filter((v) => v.status === "completed").length,
  };

  res.status(200).json({
    success: true,
    stats: {
      project: mapProjectForFrontend(projectQuery),
      tasks: { total: tasks.length, ...tasksByStatus },
      tasksByPriority,
      vendors: { total: vendors.length, ...vendorsByStatus },
    },
  });
});

module.exports = {
  getProjects,
  getProject,
  createProject,
  updateProject,
  deleteProject,
  getProjectStats,
};
