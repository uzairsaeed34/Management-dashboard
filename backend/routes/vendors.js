const express = require("express");
const router = express.Router();
const {
  getVendors, getVendor, createVendor, updateVendor, deleteVendor, bulkCreateVendors,
} = require("../controllers/vendorController");
const { protect, authorize } = require("../middleware/auth");

router.use(protect);
router.post("/bulk", bulkCreateVendors);
router.route("/").get(getVendors).post(createVendor);
router.route("/:id").get(getVendor).put(updateVendor).delete(authorize("admin"), deleteVendor);

module.exports = router;
