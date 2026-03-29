const prisma = require("../config/db");
const { asyncHandler } = require("../middleware/errorHandler");

// @desc    Get all users
// @route   GET /api/users
// @access  Admin
const getUsers = asyncHandler(async (req, res) => {
  const { role, isActive, search } = req.query;

  let where = {};
  if (role) where.role = role;
  if (isActive !== undefined) where.isActive = isActive === "true";
  if (search) {
    where.name = { contains: search };
  }

  const usersQuery = await prisma.user.findMany({
    where,
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      avatar: true,
      isActive: true,
      lastLogin: true,
      createdAt: true,
      updatedAt: true
    },
    orderBy: { createdAt: "desc" },
  });

  const users = usersQuery.map(u => ({ ...u, _id: u.id })); // For frontend compatibility

  res.status(200).json({ success: true, count: users.length, users });
});

// @desc    Get single user
// @route   GET /api/users/:id
// @access  Admin
const getUser = asyncHandler(async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.params.id },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      avatar: true,
      isActive: true,
      lastLogin: true,
      createdAt: true,
      updatedAt: true
    }
  });

  if (!user) {
    return res.status(404).json({ success: false, message: "User not found." });
  }

  user._id = user.id;
  res.status(200).json({ success: true, user });
});

// @desc    Update user (by admin)
// @route   PUT /api/users/:id
// @access  Admin
const updateUser = asyncHandler(async (req, res) => {
  const { name, email, role, isActive } = req.body;

  try {
    const user = await prisma.user.update({
      where: { id: req.params.id },
      data: { name, email, role, isActive },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        avatar: true,
        isActive: true,
        lastLogin: true,
        createdAt: true,
        updatedAt: true
      }
    });

    user._id = user.id;
    res.status(200).json({ success: true, user });
  } catch (error) {
    if (error.code === 'P2025') {
      return res.status(404).json({ success: false, message: "User not found." });
    }
    throw error;
  }
});

// @desc    Delete user
// @route   DELETE /api/users/:id
// @access  Admin
const deleteUser = asyncHandler(async (req, res) => {
  try {
    // Soft delete — deactivate instead of hard delete
    await prisma.user.update({
      where: { id: req.params.id },
      data: { isActive: false }
    });

    res.status(200).json({ success: true, message: "User deactivated successfully." });
  } catch (error) {
    if (error.code === 'P2025') {
      return res.status(404).json({ success: false, message: "User not found." });
    }
    throw error;
  }
});

// @desc    Get all PEs (for assignment dropdowns)
// @route   GET /api/users/pes
// @access  Private
const getPEs = asyncHandler(async (req, res) => {
  const pesQuery = await prisma.user.findMany({
    where: { role: "pe", isActive: true },
    select: {
      id: true,
      name: true,
      email: true
    },
    orderBy: { name: "asc" }
  });

  const pes = pesQuery.map(pe => ({ ...pe, _id: pe.id }));

  res.status(200).json({ success: true, count: pes.length, pes });
});

module.exports = { getUsers, getUser, updateUser, deleteUser, getPEs };
