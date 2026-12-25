const Pharmacy = require("../models/Pharmacy");
const Product = require("../models/Product");
async function getPharmacy(req) { return Pharmacy.findOne({ owner: req.user._id }); }
exports.list = async (req, res, next) => {
  try { const pharmacy = await getPharmacy(req); if (!pharmacy) return res.json({ products: [] }); const products = await Product.find({ pharmacy: pharmacy._id }).sort({ createdAt: -1 }); res.json({ products }); }
  catch(e) { next(e); }
};
exports.create = async (req, res, next) => {
  try {
    const pharmacy = await getPharmacy(req); if (!pharmacy) return res.status(400).json({ message: "Save your pharmacy profile before adding products." });
    const { name, category, price } = req.body;
    if (!name || price === undefined || Number(price) < 0) return res.status(400).json({ message: "Product name and a valid price are required." });
    const product = await Product.create({ pharmacy: pharmacy._id, name, category, price: Number(price) });
    res.status(201).json({ product });
  } catch(e) { next(e); }
};
exports.remove = async (req, res, next) => {
  try {
    const pharmacy = await getPharmacy(req); if (!pharmacy) return res.status(404).json({ message: "Pharmacy profile not found." });
    const product = await Product.findOneAndDelete({ _id: req.params.id, pharmacy: pharmacy._id });
    if (!product) return res.status(404).json({ message: "Product not found." });
    res.json({ message: "Product deleted." });
  } catch(e) { next(e); }
};
