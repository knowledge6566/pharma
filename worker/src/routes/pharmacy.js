import { Hono } from "hono";
import { protect } from "../middleware/auth.js";
import { uploadToImageKit } from "../utils/imagekit.js";

const pharmacy = new Hono();

// ==========================================
// PHARMACY HERO BANNER IMAGE UPLOAD
// ==========================================
pharmacy.post("/website-banner", protect, async (c) => {
  try {
    const user = c.get("user");

    const ownerPharmacy = await c.env.DB.prepare(`
      SELECT id FROM pharmacies WHERE owner_id = ?
    `).bind(user.id).first();

    if (!ownerPharmacy) {
      return c.json({
        success: false,
        message: "Create your pharmacy profile first."
      }, 404);
    }

    const formData = await c.req.formData();
    const file = formData.get("banner");

    if (!file || typeof file.arrayBuffer !== "function") {
      return c.json({
        success: false,
        message: "Please select a banner image."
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
      folder: `/mediweb/pharmacy-banners/${ownerPharmacy.id}`,
      env: c.env
    });

    const url = uploadedImage.url;

    return c.json({
      success: true,
      message: "Banner image uploaded successfully.",
      url
    });

  } catch (error) {
    console.error("Banner upload error:", error);

    return c.json({
      success: false,
      message: "Unable to upload banner image."
    }, 500);
  }
});



 // ==========================================
 // PHARMACY LOGO IMAGE UPLOAD
 // ==========================================
pharmacy.post("/logo-upload", protect, async (c) => {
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
    const file = formData.get("logo");

    if (!file || typeof file.arrayBuffer !== "function") {
      return c.json({
        success: false,
        message: "Please select a logo image."
      }, 400);
    }

    if (file.size <= 0 || file.size > 5 * 1024 * 1024) {
      return c.json({
        success: false,
        message: "Logo must be larger than 0 and no more than 5 MB."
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

    const uploadedImage = await uploadToImageKit({
      file,
      bytes,
      fileName: `${crypto.randomUUID()}.${imageType.ext}`,
      folder: `/mediweb/pharmacy-logos/${ownerPharmacy.id}`,
      env: c.env
    });

    return c.json({
      success: true,
      message: "Pharmacy logo uploaded successfully.",
      url: uploadedImage.url
    });
  } catch (error) {
    console.error("Pharmacy logo upload error:", error);

    return c.json({
      success: false,
      message: "Unable to upload pharmacy logo."
    }, 500);
  }
});


// ==========================================
// PHARMACIST PHOTO IMAGE UPLOAD
// ==========================================
pharmacy.post("/pharmacist-photo-upload", protect, async (c) => {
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
    const file = formData.get("photo");

    if (!file || typeof file.arrayBuffer !== "function") {
      return c.json({
        success: false,
        message: "Please select a pharmacist photo."
      }, 400);
    }

    if (file.size <= 0 || file.size > 5 * 1024 * 1024) {
      return c.json({
        success: false,
        message: "Photo must be larger than 0 and no more than 5 MB."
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

    const uploadedImage = await uploadToImageKit({
      file,
      bytes,
      fileName: `${crypto.randomUUID()}.${imageType.ext}`,
      folder: `/mediweb/pharmacist-photos/${ownerPharmacy.id}`,
      env: c.env
    });

    return c.json({
      success: true,
      message: "Pharmacist photo uploaded successfully.",
      url: uploadedImage.url
    });
  } catch (error) {
    console.error("Pharmacist photo upload error:", error);

    return c.json({
      success: false,
      message: "Unable to upload pharmacist photo."
    }, 500);
  }
});


// ==========================================
// MULTIPLE PHARMACIST MANAGEMENT
// ==========================================

// GET ALL PHARMACISTS FOR OWNER'S PHARMACY
pharmacy.get("/pharmacists", protect, async (c) => {
  try {
    const user = c.get("user");

    const ownerPharmacy = await c.env.DB.prepare(
      "SELECT id FROM pharmacies WHERE owner_id = ?"
    ).bind(user.id).first();

    if (!ownerPharmacy) {
      return c.json({ success: false, message: "Create your pharmacy profile first." }, 404);
    }

    const result = await c.env.DB.prepare(`
      SELECT id, name, registration_number, photo_url, created_at, updated_at
      FROM pharmacy_pharmacists
      WHERE pharmacy_id = ?
      ORDER BY created_at ASC
    `).bind(ownerPharmacy.id).all();

    return c.json({ success: true, pharmacists: result.results || [] });
  } catch (error) {
    console.error("Get pharmacists error:", error);
    return c.json({ success: false, message: "Unable to load pharmacists." }, 500);
  }
});

// ADD PHARMACIST
pharmacy.post("/pharmacists", protect, async (c) => {
  try {
    const user = c.get("user");
    const body = await c.req.json();

    const ownerPharmacy = await c.env.DB.prepare(
      "SELECT id FROM pharmacies WHERE owner_id = ?"
    ).bind(user.id).first();

    if (!ownerPharmacy) {
      return c.json({ success: false, message: "Create your pharmacy profile first." }, 404);
    }

    const name = clean(body.name, 150);
    const registrationNumber = clean(body.registration_number, 100);
    const photoUrl = clean(body.photo_url, 2048);

    if (!name) {
      return c.json({ success: false, message: "Pharmacist name is required." }, 400);
    }

    if (!validUrl(photoUrl)) {
      return c.json({ success: false, message: "Enter a valid pharmacist photo URL." }, 400);
    }

    const id = crypto.randomUUID();

    await c.env.DB.prepare(`
      INSERT INTO pharmacy_pharmacists
        (id, pharmacy_id, name, registration_number, photo_url)
      VALUES (?, ?, ?, ?, ?)
    `).bind(id, ownerPharmacy.id, name, registrationNumber, photoUrl).run();

    return c.json({
      success: true,
      message: "Pharmacist added successfully.",
      pharmacist: {
        id,
        name,
        registration_number: registrationNumber,
        photo_url: photoUrl
      }
    }, 201);
  } catch (error) {
    console.error("Add pharmacist error:", error);
    return c.json({ success: false, message: "Unable to add pharmacist." }, 500);
  }
});

// UPDATE PHARMACIST
pharmacy.put("/pharmacists/:id", protect, async (c) => {
  try {
    const user = c.get("user");
    const id = clean(c.req.param("id"), 100);
    const body = await c.req.json();

    const ownerPharmacy = await c.env.DB.prepare(
      "SELECT id FROM pharmacies WHERE owner_id = ?"
    ).bind(user.id).first();

    if (!ownerPharmacy) {
      return c.json({ success: false, message: "Pharmacy profile not found." }, 404);
    }

    const name = clean(body.name, 150);
    const registrationNumber = clean(body.registration_number, 100);
    const photoUrl = clean(body.photo_url, 2048);

    if (!name) {
      return c.json({ success: false, message: "Pharmacist name is required." }, 400);
    }

    if (!validUrl(photoUrl)) {
      return c.json({ success: false, message: "Enter a valid pharmacist photo URL." }, 400);
    }

    const result = await c.env.DB.prepare(`
      UPDATE pharmacy_pharmacists
      SET name = ?, registration_number = ?, photo_url = ?,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND pharmacy_id = ?
    `).bind(name, registrationNumber, photoUrl, id, ownerPharmacy.id).run();

    if (!result.meta?.changes) {
      return c.json({ success: false, message: "Pharmacist not found." }, 404);
    }

    return c.json({ success: true, message: "Pharmacist updated successfully." });
  } catch (error) {
    console.error("Update pharmacist error:", error);
    return c.json({ success: false, message: "Unable to update pharmacist." }, 500);
  }
});

// DELETE PHARMACIST
pharmacy.delete("/pharmacists/:id", protect, async (c) => {
  try {
    const user = c.get("user");
    const id = clean(c.req.param("id"), 100);

    const ownerPharmacy = await c.env.DB.prepare(
      "SELECT id FROM pharmacies WHERE owner_id = ?"
    ).bind(user.id).first();

    if (!ownerPharmacy) {
      return c.json({ success: false, message: "Pharmacy profile not found." }, 404);
    }

    const result = await c.env.DB.prepare(`
      DELETE FROM pharmacy_pharmacists
      WHERE id = ? AND pharmacy_id = ?
    `).bind(id, ownerPharmacy.id).run();

    if (!result.meta?.changes) {
      return c.json({ success: false, message: "Pharmacist not found." }, 404);
    }

    return c.json({ success: true, message: "Pharmacist deleted successfully." });
  } catch (error) {
    console.error("Delete pharmacist error:", error);
    return c.json({ success: false, message: "Unable to delete pharmacist." }, 500);
  }
});


const profileFields = [
  "logo_url",
  "whatsapp",
  "gstin",
  "drug_license_number",
  "drug_license_type",
  "license_holder_name",
  "pharmacist_name",
  "pharmacist_registration_number",
  "pharmacist_photo_url",
  "google_maps_url",
  "opening_hours"
];

function clean(value, maxLength = 500) {
  return String(value ?? "").trim().slice(0, maxLength);
}

function validUrl(value) {
  return !value || /^https?:\/\/\S+$/i.test(value);
}

// CREATE PHARMACY + SUBSCRIPTION
pharmacy.post("/", protect, async (c) => {
  try {
    const body = await c.req.json();
    const user = c.get("user");

    const name = clean(body.name, 120);
    const slug = clean(body.slug, 80)
      .toLowerCase()
      .replace(/\s+/g, "-");

    const phone = clean(body.phone, 30);
    const address = clean(body.address, 500);
    const description = clean(body.description, 2000);
    const planId = clean(body.plan_id, 100);

    const profile = {
      logo_url: clean(body.logo_url, 2048),
      whatsapp: clean(body.whatsapp, 30),
      gstin: clean(body.gstin, 20),
      drug_license_number: clean(body.drug_license_number, 100),
      drug_license_type: clean(body.drug_license_type, 50),
      license_holder_name: clean(body.license_holder_name, 150),
      pharmacist_name: clean(body.pharmacist_name, 150),
      pharmacist_registration_number: clean(body.pharmacist_registration_number, 100),
      pharmacist_photo_url: clean(body.pharmacist_photo_url, 2048),
      google_maps_url: clean(body.google_maps_url, 2048),
      opening_hours: clean(body.opening_hours, 1000)
    };

    if (!name) {
      return c.json({
        success: false,
        message: "Pharmacy name is required."
      }, 400);
    }

    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      return c.json({
        success: false,
        message: "Enter a valid website slug."
      }, 400);
    }

    if (
      phone.length > 30 ||
      address.length > 500 ||
      description.length > 2000
    ) {
      return c.json({
        success: false,
        message: "One or more fields exceed the allowed length."
      }, 400);
    }

    if (
      !validUrl(profile.logo_url) ||
      !validUrl(profile.pharmacist_photo_url) ||
      !validUrl(profile.google_maps_url)
    ) {
      return c.json({
        success: false,
        message: "Image and Google Maps links must be valid HTTP or HTTPS URLs."
      }, 400);
    }

    if (!planId) {
      return c.json({
        success: false,
        message: "Please select a subscription plan."
      }, 400);
    }

    const existingPharmacy = await c.env.DB.prepare(
      "SELECT id FROM pharmacies WHERE owner_id = ?"
    ).bind(user.id).first();

    if (existingPharmacy) {
      return c.json({
        success: false,
        message: "You have already created a pharmacy profile."
      }, 409);
    }

    const existingSlug = await c.env.DB.prepare(
      "SELECT id FROM pharmacies WHERE slug = ?"
    ).bind(slug).first();

    if (existingSlug) {
      return c.json({
        success: false,
        message: "This website address is already taken."
      }, 409);
    }

    const selectedPlan = await c.env.DB.prepare(`
      SELECT id, name, monthly_price
      FROM plans
      WHERE id = ? AND is_active = 1 AND monthly_price > 0
    `).bind(planId).first();

    if (!selectedPlan) {
      return c.json({
        success: false,
        message: "Selected plan is unavailable."
      }, 400);
    }

    const pharmacyId = crypto.randomUUID();
    const subscriptionId = crypto.randomUUID();

    await c.env.DB.batch([
      c.env.DB.prepare(`
        INSERT INTO pharmacies (
          id, owner_id, name, slug, phone, address, description,
          logo_url, whatsapp, gstin, drug_license_number,
          drug_license_type, license_holder_name, pharmacist_name,
          pharmacist_registration_number, pharmacist_photo_url,
          google_maps_url, opening_hours
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).bind(
        pharmacyId,
        user.id,
        name,
        slug,
        phone,
        address,
        description,
        ...profileFields.map(field => profile[field])
      ),

      c.env.DB.prepare(`
        INSERT INTO subscriptions
        (id, pharmacy_id, plan_id, status, starts_at, ends_at)
        VALUES (?, ?, ?, 'trial', CURRENT_TIMESTAMP, datetime(CURRENT_TIMESTAMP, '+7 days'))
      `).bind(subscriptionId, pharmacyId, planId)
    ]);

    return c.json({
      success: true,
      message: "Your pharmacy profile has been created successfully! Your 7-day FREE trial is now active. No payment is required today.",
      pharmacy: {
        id: pharmacyId,
        owner_id: user.id,
        name,
        slug,
        phone,
        address,
        description,
        ...profile,
        website: `/${slug}`
      },
      subscription: {
        id: subscriptionId,
        plan_id: planId,
        plan_name: selectedPlan.name,
        monthly_price: selectedPlan.monthly_price,
        status: "trial"
      }
    }, 201);

  } catch (error) {
    console.error("Create pharmacy error:", error);
    return c.json({
      success: false,
      message: "Unable to create pharmacy profile."
    }, 500);
  }
});

// GET OWNER'S PHARMACY PROFILE WITH SUBSCRIPTION
pharmacy.get("/me", protect, async (c) => {
  try {
    const user = c.get("user");

    const result = await c.env.DB.prepare(`
      SELECT
        pharmacies.*,
        subscriptions.id AS subscription_id,
        subscriptions.status AS subscription_status,
        subscriptions.starts_at AS subscription_starts_at,
        subscriptions.ends_at AS subscription_ends_at,
        plans.id AS subscription_plan_id,
        plans.name AS subscription_plan_name,
        plans.monthly_price AS subscription_monthly_price
      FROM pharmacies
      LEFT JOIN subscriptions
        ON subscriptions.pharmacy_id = pharmacies.id
      LEFT JOIN plans
        ON plans.id = subscriptions.plan_id
      WHERE pharmacies.owner_id = ?
      ORDER BY subscriptions.created_at DESC
      LIMIT 1
    `).bind(user.id).first();

    if (!result) {
      return c.json({
        success: false,
        message: "Pharmacy profile not found."
      }, 404);
    }

    return c.json({
      success: true,
      pharmacy: result
    });

  } catch (error) {
    console.error("Get pharmacy error:", error);
    return c.json({
      success: false,
      message: "Unable to fetch pharmacy profile."
    }, 500);
  }
});

// UPDATE OWNER'S PHARMACY PROFILE
pharmacy.put("/me", protect, async (c) => {
  try {
    const user = c.get("user");
    const body = await c.req.json();

    const existing = await c.env.DB.prepare(
      "SELECT id FROM pharmacies WHERE owner_id = ?"
    ).bind(user.id).first();

    if (!existing) {
      return c.json({
        success: false,
        message: "Create your pharmacy profile first."
      }, 404);
    }

    const name = clean(body.name, 120);
    const slug = clean(body.slug, 80)
      .toLowerCase()
      .replace(/\s+/g, "-");

    const phone = clean(body.phone, 30);
    const address = clean(body.address, 500);
    const description = clean(body.description, 2000);

    const profile = {};
    for (const field of profileFields) {
      profile[field] = clean(body[field], field.includes("url") ? 2048 : 1000);
    }

    if (!name) {
      return c.json({
        success: false,
        message: "Pharmacy name is required."
      }, 400);
    }

    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      return c.json({
        success: false,
        message: "Enter a valid website slug."
      }, 400);
    }

    if (
      !validUrl(profile.logo_url) ||
      !validUrl(profile.pharmacist_photo_url) ||
      !validUrl(profile.google_maps_url)
    ) {
      return c.json({
        success: false,
        message: "Image and Google Maps links must be valid HTTP or HTTPS URLs."
      }, 400);
    }

    const duplicateSlug = await c.env.DB.prepare(`
      SELECT id FROM pharmacies
      WHERE slug = ? AND owner_id != ?
    `).bind(slug, user.id).first();

    if (duplicateSlug) {
      return c.json({
        success: false,
        message: "This website address is already taken."
      }, 409);
    }

    await c.env.DB.prepare(`
      UPDATE pharmacies
      SET
        name = ?, slug = ?, phone = ?, address = ?, description = ?,
        logo_url = ?, whatsapp = ?, gstin = ?, drug_license_number = ?,
        drug_license_type = ?, license_holder_name = ?, pharmacist_name = ?,
        pharmacist_registration_number = ?, pharmacist_photo_url = ?,
        google_maps_url = ?, opening_hours = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE owner_id = ?
    `).bind(
      name,
      slug,
      phone,
      address,
      description,
      ...profileFields.map(field => profile[field]),
      user.id
    ).run();

    return c.json({
      success: true,
      message: "Pharmacy profile updated successfully."
    });

  } catch (error) {
    console.error("Update pharmacy error:", error);
    return c.json({
      success: false,
      message: "Unable to update pharmacy profile."
    }, 500);
  }
});

// ==========================================
// PHARMACY WEBSITE CUSTOMIZER API
// ==========================================

// GET OWNER'S WEBSITE SETTINGS
pharmacy.get("/website-settings", protect, async (c) => {
  try {
    const user = c.get("user");

    const ownerPharmacy = await c.env.DB.prepare(`
      SELECT id FROM pharmacies
      WHERE owner_id = ?
    `).bind(user.id).first();

    if (!ownerPharmacy) {
      return c.json({
        success: false,
        message: "Create your pharmacy profile first."
      }, 404);
    }

    // Create default settings if they do not exist.
    await c.env.DB.prepare(`
      INSERT OR IGNORE INTO pharmacy_website_settings
      (id, pharmacy_id)
      VALUES (?, ?)
    `).bind(
      crypto.randomUUID(),
      ownerPharmacy.id
    ).run();

    const settings = await c.env.DB.prepare(`
      SELECT
        theme,
        primary_color,
        secondary_color,
        accent_color,
        hero_title,
        hero_subtitle,
        hero_banner_url,
        about_text,
        updated_at
      FROM pharmacy_website_settings
      WHERE pharmacy_id = ?
    `).bind(ownerPharmacy.id).first();

    return c.json({
      success: true,
      settings
    });

  } catch (error) {
    console.error("Get website settings error:", error);

    return c.json({
      success: false,
      message: "Unable to load website settings."
    }, 500);
  }
});


// SAVE OWNER'S WEBSITE SETTINGS
pharmacy.put("/website-settings", protect, async (c) => {
  try {
    const user = c.get("user");
    const body = await c.req.json();

    const ownerPharmacy = await c.env.DB.prepare(`
      SELECT id FROM pharmacies
      WHERE owner_id = ?
    `).bind(user.id).first();

    if (!ownerPharmacy) {
      return c.json({
        success: false,
        message: "Create your pharmacy profile first."
      }, 404);
    }

    const allowedThemes = [
      "classic",
      "ocean",
      "lavender"
    ];

    const theme = clean(body.theme, 30) || "classic";

    const primaryColor = clean(body.primary_color, 7);
    const secondaryColor = clean(body.secondary_color, 7);
    const accentColor = clean(body.accent_color, 7);

    const heroTitle = clean(body.hero_title, 120);
    const heroSubtitle = clean(body.hero_subtitle, 300);
    const heroBannerUrl = clean(body.hero_banner_url, 2048);
    const aboutText = clean(body.about_text, 2000);

    const validColor = value => /^#[0-9a-fA-F]{6}$/.test(value);

    if (!allowedThemes.includes(theme)) {
      return c.json({
        success: false,
        message: "Please select a valid website theme."
      }, 400);
    }

    if (
      !validColor(primaryColor) ||
      !validColor(secondaryColor) ||
      !validColor(accentColor)
    ) {
      return c.json({
        success: false,
        message: "Please enter valid six-digit hexadecimal colours."
      }, 400);
    }

    if (!heroTitle || !heroSubtitle) {
      return c.json({
        success: false,
        message: "Hero title and subtitle are required."
      }, 400);
    }

    if (!validUrl(heroBannerUrl)) {
      return c.json({
        success: false,
        message: "Banner image must be a valid HTTP or HTTPS URL."
      }, 400);
    }

    // Ensure settings exist for this pharmacy.
    await c.env.DB.prepare(`
      INSERT OR IGNORE INTO pharmacy_website_settings
      (id, pharmacy_id)
      VALUES (?, ?)
    `).bind(
      crypto.randomUUID(),
      ownerPharmacy.id
    ).run();

    await c.env.DB.prepare(`
      UPDATE pharmacy_website_settings
      SET
        theme = ?,
        primary_color = ?,
        secondary_color = ?,
        accent_color = ?,
        hero_title = ?,
        hero_subtitle = ?,
        hero_banner_url = ?,
        about_text = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE pharmacy_id = ?
    `).bind(
      theme,
      primaryColor,
      secondaryColor,
      accentColor,
      heroTitle,
      heroSubtitle,
      heroBannerUrl,
      aboutText,
      ownerPharmacy.id
    ).run();

    return c.json({
      success: true,
      message: "Website settings saved successfully."
    });

  } catch (error) {
    console.error("Save website settings error:", error);

    return c.json({
      success: false,
      message: "Unable to save website settings."
    }, 500);
  }
});

export default pharmacy;
