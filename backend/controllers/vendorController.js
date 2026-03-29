const prisma = require("../config/db");
const { asyncHandler } = require("../middleware/errorHandler");

// Helper to map populated fields for frontend
const mapVendorForFrontend = (vendor) => ({
  ...vendor,
  _id: vendor.id,
  project: vendor.project ? { ...vendor.project, _id: vendor.project.id } : vendor.projectId,
  createdBy: vendor.createdBy ? { ...vendor.createdBy, _id: vendor.createdBy.id } : vendor.createdById,
});

// @desc    Get all vendors
// @route   GET /api/vendors
// @access  Private
const getVendors = asyncHandler(async (req, res) => {
  const { project, status, search, promptCreated } = req.query;

  let where = {};
  if (project) where.projectId = project;
  if (status) where.status = status;
  
  if (promptCreated !== undefined) {
    where.promptCreated = promptCreated === "true";
  }
  
  if (search) {
    where.vendorName = { contains: search };
  }

  const vendorsQuery = await prisma.vendor.findMany({
    where,
    include: {
      project: { select: { id: true, name: true, color: true } },
      createdBy: { select: { id: true, name: true, email: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  const vendors = vendorsQuery.map(mapVendorForFrontend);
  res.status(200).json({ success: true, count: vendors.length, vendors });
});

// @desc    Get single vendor
// @route   GET /api/vendors/:id
// @access  Private
const getVendor = asyncHandler(async (req, res) => {
  const vendorQuery = await prisma.vendor.findUnique({
    where: { id: req.params.id },
    include: {
      project: { select: { id: true, name: true, color: true } },
      createdBy: { select: { id: true, name: true, email: true } },
    },
  });

  if (!vendorQuery) {
    return res.status(404).json({ success: false, message: "Vendor not found." });
  }

  res.status(200).json({ success: true, vendor: mapVendorForFrontend(vendorQuery) });
});

// @desc    Create vendor
// @route   POST /api/vendors
// @access  Private
const createVendor = asyncHandler(async (req, res) => {
  const userId = req.user._id || req.user.id;
  const { project, vendorName, status, notes, vendorType, country, completedDate, promptCreated } = req.body;

  let vendorData = {
    vendorName,
    projectId: project,
    createdById: userId,
    status: status || "pending",
    notes,
    vendorType,
    country,
    promptCreated: promptCreated || false
  };

  if (completedDate) vendorData.completedDate = new Date(completedDate);

  const vendorQuery = await prisma.vendor.create({
    data: vendorData,
    include: {
      project: { select: { id: true, name: true, color: true } },
      createdBy: { select: { id: true, name: true, email: true } },
    },
  });

  res.status(201).json({ success: true, vendor: mapVendorForFrontend(vendorQuery) });
});

// @desc    Update vendor
// @route   PUT /api/vendors/:id
// @access  Private
const updateVendor = asyncHandler(async (req, res) => {
  const { project, ...restData } = req.body;
  
  if (project) {
    restData.projectId = project;
  }
  
  if (restData.status === "completed") {
    restData.completedDate = restData.completedDate ? new Date(restData.completedDate) : new Date();
    restData.promptCreated = true;
  }

  try {
    const vendorQuery = await prisma.vendor.update({
      where: { id: req.params.id },
      data: restData,
      include: {
        project: { select: { id: true, name: true, color: true } },
        createdBy: { select: { id: true, name: true, email: true } },
      },
    });

    // Sync completedScope on the project when a vendor is marked completed
    if (restData.status) {
      const completedCount = await prisma.vendor.count({
        where: { projectId: vendorQuery.projectId, status: "completed" }
      });
      
      await prisma.project.update({
        where: { id: vendorQuery.projectId },
        data: { completedScope: completedCount }
      });
    }

    res.status(200).json({ success: true, vendor: mapVendorForFrontend(vendorQuery) });
  } catch (error) {
    if (error.code === 'P2025') {
      return res.status(404).json({ success: false, message: "Vendor not found." });
    }
    throw error;
  }
});

// @desc    Delete vendor
// @route   DELETE /api/vendors/:id
// @access  Admin
const deleteVendor = asyncHandler(async (req, res) => {
  try {
    await prisma.vendor.delete({
      where: { id: req.params.id }
    });
    res.status(200).json({ success: true, message: "Vendor deleted." });
  } catch (error) {
    if (error.code === 'P2025') {
      return res.status(404).json({ success: false, message: "Vendor not found." });
    }
    throw error;
  }
});

// @desc    Bulk create vendors
// @route   POST /api/vendors/bulk
// @access  Admin
const bulkCreateVendors = asyncHandler(async (req, res) => {
  const { vendors, projectId } = req.body;
  const userId = req.user._id || req.user.id;

  if (!Array.isArray(vendors) || vendors.length === 0) {
    return res.status(400).json({ success: false, message: "Vendors array is required." });
  }

  const docs = vendors.map((v) => ({
    vendorName: v.vendorName,
    projectId: projectId,
    createdById: userId,
    status: v.status || "pending",
    notes: v.notes,
    vendorType: v.vendorType,
    country: v.country
  }));

  const createdCount = await prisma.vendor.createMany({
    data: docs
  });

  // Fetch the recently created docs since createMany only returns the count
  const latestVendors = await prisma.vendor.findMany({
    where: { projectId, createdById: userId },
    orderBy: { createdAt: "desc" },
    take: createdCount.count
  });

  const createdVendors = latestVendors.map(mapVendorForFrontend);

  res.status(201).json({ success: true, count: createdCount.count, vendors: createdVendors });
});

module.exports = {
  getVendors,
  getVendor,
  createVendor,
  updateVendor,
  deleteVendor,
  bulkCreateVendors,
};
