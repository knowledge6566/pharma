const router = require("express").Router();
const { protect } = require("../middleware/auth");
const controller = require("../controllers/pharmacyController");
router.use(protect);
router.get("/me", controller.getMine);
router.put("/me", controller.saveMine);
module.exports = router;
