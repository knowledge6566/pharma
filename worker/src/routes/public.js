import { Hono } from "hono";


const publicRoutes = new Hono();

async function hasSubscriptionAccess(DB, pharmacyId) {
  const subscription = await DB.prepare(`
    SELECT status,
      CASE
        WHEN status = 'trial'
          AND datetime(COALESCE(ends_at, datetime(starts_at, '+7 days'))) <= CURRENT_TIMESTAMP
        THEN 1
        WHEN status = 'active'
          AND ends_at IS NOT NULL
          AND datetime(ends_at) <= CURRENT_TIMESTAMP
        THEN 1
        ELSE 0
      END AS is_expired
    FROM subscriptions
    WHERE pharmacy_id = ?
    ORDER BY created_at DESC
    LIMIT 1
  `).bind(pharmacyId).first();

  if (!subscription) return true;
  if (["cancelled", "past_due"].includes(subscription.status)) return false;
  if (["trial", "active"].includes(subscription.status) && Number(subscription.is_expired) === 1) return false;
  return true;
}

function getValidVisitorId(value) {
  const id = String(value || "").trim();
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
    ? id
    : null;
}


// SERVE PUBLIC PHARMACY BANNER IMAGES FROM R2
publicRoutes.get("/uploads/*", async (c) => {
  try {
    if (!c.env.BANNER_BUCKET) {
      return c.json({ success: false, message: "Image storage is unavailable." }, 503);
    }

    const marker = "/uploads/";
    const path = new URL(c.req.url).pathname;
    const position = path.lastIndexOf(marker);

    if (position === -1) {
      return c.json({ success: false, message: "Image not found." }, 404);
    }

    const encodedKey = path.slice(position + marker.length);
    const key = encodedKey.split("/").map(decodeURIComponent).join("/");

    if (!/^pharmacy-(?:banners|products)\/[a-zA-Z0-9-]+\/[a-f0-9-]+\.(jpg|png|webp)$/i.test(key)) {
      return c.json({ success: false, message: "Invalid image path." }, 400);
    }

    const object = await c.env.BANNER_BUCKET.get(key);

    if (!object) {
      return c.json({ success: false, message: "Image not found." }, 404);
    }

    const headers = new Headers();
    object.writeHttpMetadata(headers);
    headers.set("ETag", object.httpEtag);
    headers.set("X-Content-Type-Options", "nosniff");
    headers.set("Cache-Control", "public, max-age=31536000, immutable");

    return new Response(object.body, { headers });

  } catch (error) {
    console.error("Public banner image error:", error);
    return c.json({ success: false, message: "Unable to load image." }, 500);
  }
});

// GET PUBLIC PHARMACY WEBSITE
publicRoutes.get("/pharmacy/:slug", async (c) => {
  try {
    const slug = c.req.param("slug").toLowerCase();

    const pharmacy = await c.env.DB.prepare(`
      SELECT
        id, name, slug, phone, whatsapp, address, description,
        logo_url, gstin, drug_license_number, drug_license_type,
        license_holder_name, pharmacist_name,
        pharmacist_registration_number, pharmacist_photo_url,
        google_maps_url, opening_hours
      FROM pharmacies
      WHERE slug = ? AND is_active = 1
    `).bind(slug).first();

    if (!pharmacy) {
      return c.json({
        success: false,
        message: "Pharmacy website not found."
      }, 404);
    }

    if (await hasSubscriptionAccess(c.env.DB, pharmacy.id) === false) {
      return c.json({
        success: false,
        message: "This pharmacy website is temporarily unavailable because its subscription has expired. Please contact the pharmacy owner."
      }, 403);
    }

    const pharmacistResult = await c.env.DB.prepare(`
      SELECT id, name, registration_number, photo_url
      FROM pharmacy_pharmacists
      WHERE pharmacy_id = ?
      ORDER BY created_at ASC
    `).bind(pharmacy.id).all();

    const result = await c.env.DB.prepare(`
      SELECT
        id, name, category, brand, generic_name, strength,
        dosage_form, pack_size, price, mrp, description, image_url
      FROM products
      WHERE pharmacy_id = ? AND is_available = 1
      ORDER BY name ASC
    `).bind(pharmacy.id).all();

    // Load the pharmacy's saved website customizer settings.
    let websiteSettings = await c.env.DB.prepare(`
      SELECT
        theme,
        primary_color,
        secondary_color,
        accent_color,
        hero_title,
        hero_subtitle,
        hero_banner_url,
        about_text
      FROM pharmacy_website_settings
      WHERE pharmacy_id = ?
    `).bind(pharmacy.id).first();

    // Fallback defaults if settings are unavailable.
    if (!websiteSettings) {
      websiteSettings = {
        theme: "classic",
        primary_color: "#13866c",
        secondary_color: "#0d6654",
        accent_color: "#e9f7f2",
        hero_title: "Healthcare you can trust. Every single day.",
        hero_subtitle: "Your trusted neighbourhood pharmacy.",
        hero_banner_url: "",
        about_text: pharmacy.description || ""
      };
    }

    // Record a public website visit with anonymous visitor ID.
    const visitorId = getValidVisitorId(c.req.query("visitor_id"));

    await c.env.DB.prepare(`
      INSERT INTO pharmacy_analytics
      (id, pharmacy_id, event_type, visitor_id)
      VALUES (?, ?, 'page_view', ?)
    `).bind(crypto.randomUUID(), pharmacy.id, visitorId).run();
    return c.json({
      success: true,
      pharmacy,
      pharmacists: pharmacistResult.results || [],
      website_settings: websiteSettings,
      total_products: result.results.length,
      products: result.results
    });

  } catch (error) {
    console.error("Public pharmacy error:", error);

    return c.json({
      success: false,
      message: "Unable to load pharmacy website."
    }, 500);
  }
});

// RECORD PUBLIC WEBSITE INTERACTIONS
publicRoutes.post("/pharmacy/:slug/analytics", async (c) => {
  try {
    const slug = c.req.param("slug").toLowerCase();
    const body = await c.req.json();

    const eventType = String(body.event_type || "").trim();
    const productId = body.product_id
      ? String(body.product_id).trim()
      : null;
    const visitorId = getValidVisitorId(body.visitor_id);

    const allowedEvents = [
      "product_view",
      "whatsapp_click"
    ];

    if (!allowedEvents.includes(eventType)) {
      return c.json({
        success: false,
        message: "Invalid analytics event."
      }, 400);
    }

    const pharmacy = await c.env.DB.prepare(`
      SELECT id FROM pharmacies
      WHERE slug = ? AND is_active = 1
    `).bind(slug).first();

    if (!pharmacy) {
      return c.json({
        success: false,
        message: "Pharmacy website not found."
      }, 404);
    }

    if (await hasSubscriptionAccess(c.env.DB, pharmacy.id) === false) {
      return c.json({
        success: false,
        message: "Subscription expired. Public analytics is unavailable."
      }, 403);
    }

    if (productId) {
      const product = await c.env.DB.prepare(`
        SELECT id FROM products
        WHERE id = ? AND pharmacy_id = ? AND is_available = 1
      `).bind(productId, pharmacy.id).first();

      if (!product) {
        return c.json({
          success: false,
          message: "Product not found."
        }, 404);
      }
    } else if (eventType === "product_view") {
      return c.json({
        success: false,
        message: "Product ID is required."
      }, 400);
    }

    await c.env.DB.prepare(`
      INSERT INTO pharmacy_analytics
      (id, pharmacy_id, product_id, event_type, visitor_id)
      VALUES (?, ?, ?, ?, ?)
    `).bind(
      crypto.randomUUID(),
      pharmacy.id,
      productId,
      eventType,
      visitorId
    ).run();

    return c.json({
      success: true,
      message: "Analytics event recorded."
    });

  } catch (error) {
    console.error("Analytics error:", error);

    return c.json({
      success: false,
      message: "Unable to record analytics."
    }, 500);
  }
});

export default publicRoutes;
