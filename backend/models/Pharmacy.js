const mongoose = require("mongoose");
const pharmacySchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  slug: { type: String, required: true, unique: true, lowercase: true, trim: true, match: /^[a-z0-9-]+$/ },
  phone: { type: String, trim: true, maxlength: 30 },
  address: { type: String, trim: true, maxlength: 250 },
  description: { type: String, trim: true, maxlength: 1000 },
  isActive: { type: Boolean, default: true }
}, { timestamps: true });
module.exports = mongoose.model("Pharmacy", pharmacySchema);
