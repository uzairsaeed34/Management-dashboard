const express = require("express");
const router = express.Router();
const { getUsers, getUser, updateUser, deleteUser, getPEs } = require("../controllers/userController");
const { protect, authorize } = require("../middleware/auth");

router.use(protect);

router.get("/pes", getPEs); // accessible to all logged-in users
router.get("/", authorize("admin"), getUsers);
router.get("/:id", authorize("admin"), getUser);
router.put("/:id", authorize("admin"), updateUser);
router.delete("/:id", authorize("admin"), deleteUser);

module.exports = router;
