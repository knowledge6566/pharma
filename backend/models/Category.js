const mongoose = require("mongoose");
const categorySchema = new mongoose.Schema({
  pharmacy: { type: mongoose.Schema.Types.ObjectId, ref: "Pharmacy", required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 80 }
}, { timestamps: true });
categorySchema.index({ pharmacy: 1, name: 1 }, { unique: true });
module.exports = mongoose.model("Category", categorySchema);
