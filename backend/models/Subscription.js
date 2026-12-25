const mongoose = require("mongoose");
const schema = new mongoose.Schema({
  pharmacy: { type: mongoose.Schema.Types.ObjectId, ref: "Pharmacy", required: true },
  plan: { type: mongoose.Schema.Types.ObjectId, ref: "Plan" },
  status: { type: String, enum: ["trial", "active", "past_due", "cancelled"], default: "trial" },
  startsAt: Date, endsAt: Date, providerReference: String
}, { timestamps: true });
module.exports = mongoose.model("Subscription", schema);
