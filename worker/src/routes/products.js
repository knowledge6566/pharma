import { Hono } from "hono";
import { protect } from "../middleware/auth.js";
import { uploadToImageKit } from "../utils/imagekit.js";

const products = new Hono();

function clean(value, maxLength = 500) {
  return String(value ?? "").trim().slice(0, maxLength);
}

function validImageUrl(value) {
  return !value || /^https?:\/\/\S+$/i.test(value);
}

function getProductData(body) {
  return {
    name: clean(body.name, 150),
    category: clean(body.category, 100),
    brand: clean(body.brand, 150),
    generic_name: clean(body.generic_name, 250),
    strength: clean(body.strength, 100),
    dosage_form: clean(body.dosage_form, 100),
    pack_size: clean(body.pack_size, 100),
    description: clean(body.description, 2000),
    image_url: clean(body.image_url, 2048),
    price: Number(body.price),
    mrp: body.mrp === "" || body.mrp === null || body.mrp === undefined
      ? null
      : Number(body.mrp),
    is_available: body.is_available === false || body.is_available === 0 ? 0 : 1
  };
}

function validateProduct(data) {
  if (
    !data.name ||
    !Number.isFinite(data.price) ||
    data.price < 0
  ) {
    return "Valid product name and price are required.";
  }

  if (
    data.mrp !== null &&
    (!Number.isFinite(data.mrp) || data.mrp < 0)
  ) {
    return "Enter a valid MRP.";
  }

  if (data.mrp !== null && data.mrp < data.price) {
    return "MRP should not be lower than the listed price.";
  }

  if (!validImageUrl(data.image_url)) {
    return "Image URL must begin with http:// or https://.";
  }

  return null;
}

// ADD PRODUCT
products.post("/", protect, async (c) => {
  try {
    const user = c.get("user");
    const body = await c.req.json();
    const data = getProductData(body);

    const error = validateProduct(data);
    if (error) {
      return c.json({ success: false, message: error }, 400);
    }

    const pharmacy = await c.env.DB.prepare(
      "SELECT id FROM pharmacies WHERE owner_id = ?"
    ).bind(user.id).first();

    if (!pharmacy) {
      return c.json({
        success: false,
        message: "Create your pharmacy profile first."
      }, 404);
    }

    const id = crypto.randomUUID();

    await c.env.DB.prepare(`
      INSERT INTO products (
        id, pharmacy_id, name, category, price, description,
        image_url, is_available, brand, generic_name,
        strength, dosage_form, pack_size, mrp
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(
      id,
      pharmacy.id,
      data.name,
      data.category,
      data.price,
      data.description,
      data.image_url,
      data.is_available,
      data.brand,
      data.generic_name,
      data.strength,
      data.dosage_form,
      data.pack_size,
      data.mrp
    ).run();

    return c.json({
      success: true,
      message: "Product added successfully.",
      product: {
        id,
        pharmacy_id: pharmacy.id,
        ...data
      }
    }, 201);

  } catch (error) {
    console.error("Add product error:", error);
    return c.json({
      success: false,
      message: "Unable to add product."
    }, 500);
  }
});

// LIST OWNER PRODUCTS
products.get("/", protect, async (c) => {
  try {
    const user = c.get("user");

    const pharmacy = await c.env.DB.prepare(
      "SELECT id FROM pharmacies WHERE owner_id = ?"
    ).bind(user.id).first();

    if (!pharmacy) {
      return c.json({
        success: false,
        message: "Pharmacy not found."
      }, 404);
    }

    const result = await c.env.DB.prepare(`
      SELECT
        id, name, category, price, mrp, brand, generic_name,
        strength, dosage_form, pack_size, description, image_url,
        is_available, created_at, updated_at
      FROM products
      WHERE pharmacy_id = ?
      ORDER BY created_at DESC
    `).bind(pharmacy.id).all();

    return c.json({
      success: true,
      total: result.results.length,
      products: result.results
    });

  } catch (error) {
    console.error("List products error:", error);
    return c.json({
      success: false,
      message: "Unable to fetch products."
    }, 500);
  }
});

// GET SINGLE PRODUCT
products.get("/:id", protect, async (c) => {
  try {
    const user = c.get("user");

    const product = await c.env.DB.prepare(`
      SELECT p.*
      FROM products p
      JOIN pharmacies ph ON ph.id = p.pharmacy_id
      WHERE p.id = ? AND ph.owner_id = ?
    `).bind(c.req.param("id"), user.id).first();

    if (!product) {
      return c.json({
        success: false,
        message: "Product not found."
      }, 404);
    }

    return c.json({ success: true, product });

  } catch (error) {
    console.error("Get product error:", error);
    return c.json({
      success: false,
      message: "Unable to fetch product."
    }, 500);
  }
});

// UPDATE PRODUCT
products.put("/:id", protect, async (c) => {
  try {
    const user = c.get("user");
    const body = await c.req.json();
    const data = getProductData(body);

    const error = validateProduct(data);
    if (error) {
      return c.json({ success: false, message: error }, 400);
    }

    const result = await c.env.DB.prepare(`
      UPDATE products
      SET
        name = ?, category = ?, price = ?, mrp = ?,
        brand = ?, generic_name = ?, strength = ?,
        dosage_form = ?, pack_size = ?, description = ?,
        image_url = ?, is_available = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
      AND pharmacy_id IN (
        SELECT id FROM pharmacies WHERE owner_id = ?
      )
    `).bind(
      data.name,
      data.category,
      data.price,
      data.mrp,
      data.brand,
      data.generic_name,
      data.strength,
      data.dosage_form,
      data.pack_size,
      data.description,
      data.image_url,
      data.is_available,
      c.req.param("id"),
      user.id
    ).run();

    if (result.meta.changes === 0) {
      return c.json({
        success: false,
        message: "Product not found."
      }, 404);
    }

    return c.json({
      success: true,
      message: "Product updated successfully."
    });

  } catch (error) {
    console.error("Update product error:", error);
    return c.json({
      success: false,
      message: "Unable to update product."
    }, 500);
  }
});

// DELETE PRODUCT
products.delete("/:id", protect, async (c) => {
  try {
    const user = c.get("user");

    const result = await c.env.DB.prepare(`
      DELETE FROM products
      WHERE id = ?
      AND pharmacy_id IN (
        SELECT id FROM pharmacies WHERE owner_id = ?
      )
    `).bind(c.req.param("id"), user.id).run();

    if (result.meta.changes === 0) {
      return c.json({
        success: false,
        message: "Product not found."
      }, 404);
    }

    return c.json({
      success: true,
      message: "Product deleted successfully."
    });

  } catch (error) {
    console.error("Delete product error:", error);
    return c.json({
      success: false,
      message: "Unable to delete product."
    }, 500);
  }
});


// UPLOAD PRODUCT IMAGE
products.post("/upload-image", protect, async (c) => {
  try {
    const user = c.get("user");

    const ownerPharmacy = await c.env.DB.prepare(
      "SELECT id FROM pharmacies WHERE owner_id = ?"
    ).bind(user.id).first();

    if (!ownerPharmacy) {
      return c.json({
        success: false,
        message: "Create your pharmacy profile first."
      }, 404);
    }

    const formData = await c.req.formData();
    const file = formData.get("image");

    if (!file || typeof file.arrayBuffer !== "function") {
      return c.json({
        success: false,
        message: "Please select a product image."
      }, 400);
    }

    if (file.size <= 0 || file.size > 5 * 1024 * 1024) {
      return c.json({
        success: false,
        message: "Image must be larger than 0 and no more than 5 MB."
      }, 400);
    }

    const allowedTypes = {
      "image/jpeg": { ext: "jpg", signature: [0xFF, 0xD8, 0xFF] },
      "image/png": { ext: "png", signature: [0x89, 0x50, 0x4E, 0x47] },
      "image/webp": { ext: "webp", signature: [0x52, 0x49, 0x46, 0x46] }
    };

    const imageType = allowedTypes[file.type];

    if (!imageType) {
      return c.json({
        success: false,
        message: "Only JPG, PNG and WebP images are allowed."
      }, 400);
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const signatureMatches = imageType.signature.every(
      (byte, index) => bytes[index] === byte
    );

    if (!signatureMatches) {
      return c.json({
        success: false,
        message: "The selected file is not a valid image."
      }, 400);
    }

    const fileName = `${crypto.randomUUID()}.${imageType.ext}`;

    const uploadedImage = await uploadToImageKit({
      file,
      bytes,
      fileName,
      folder: `/mediweb/pharmacy-products/${ownerPharmacy.id}`,
      env: c.env
    });

    const url = uploadedImage.url;

    return c.json({
      success: true,
      message: "Product image uploaded successfully.",
      url
    });

  } catch (error) {
    console.error("Product image upload error:", error);

    return c.json({
      success: false,
      message: "Unable to upload product image."
    }, 500);
  }
});

export default products;
