const mongoose = require("mongoose");
const schema = new mongoose.Schema({
  name: { type: String, required: true, unique: true },
  monthlyPrice: { type: Number, min: 0, default: 0 },
  features: [{ type: String }],
  isActive: { type: Boolean, default: true }
}, { timestamps: true });
module.exports = mongoose.model("Plan", schema);
