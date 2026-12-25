const mongoose = require("mongoose");
const productSchema = new mongoose.Schema({
  pharmacy: { type: mongoose.Schema.Types.ObjectId, ref: "Pharmacy", required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 150 },
  category: { type: String, trim: true, maxlength: 80, default: "" },
  price: { type: Number, required: true, min: 0 },
  description: { type: String, trim: true, maxlength: 1000, default: "" },
  imageUrl: { type: String, trim: true, default: "" },
  isAvailable: { type: Boolean, default: true }
}, { timestamps: true });
module.exports = mongoose.model("Product", productSchema);
