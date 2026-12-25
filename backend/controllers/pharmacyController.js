const Pharmacy = require("../models/Pharmacy");
exports.getMine = async (req, res, next) => { try { const pharmacy = await Pharmacy.findOne({ owner: req.user._id }); res.json({ pharmacy }); } catch(e) { next(e); } };
exports.saveMine = async (req, res, next) => {
  try {
    const { name, slug, phone, address, description } = req.body;
    if (!name || !slug) return res.status(400).json({ message: "Pharmacy name and website slug are required." });
    const cleanSlug = String(slug).toLowerCase().trim();
    const conflict = await Pharmacy.findOne({ slug: cleanSlug, owner: { $ne: req.user._id } });
    if (conflict) return res.status(409).json({ message: "This website slug is already taken." });
    const pharmacy = await Pharmacy.findOneAndUpdate({ owner: req.user._id }, { name, slug: cleanSlug, phone, address, description }, { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true });
    res.json({ pharmacy });
  } catch(e) { next(e); }
};
