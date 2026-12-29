
import { Hono } from "hono";
import { protect, requireAdmin } from "../middleware/auth.js";

const adminPharmacies = new Hono();

// Every route requires administrator authentication.
adminPharmacies.use("*", protect, requireAdmin);

// GET ALL PHARMACIES
adminPharmacies.get("/", async (c) => {
  try {
    const search = (c.req.query("search") || "").trim();

    let query = `
      SELECT
        p.id,
        p.name,
        p.slug,
        p.phone,
        p.address,
        p.description,
        p.is_active,
        p.created_at,
        u.id AS owner_id,
        u.name AS owner_name,
        u.email AS owner_email
      FROM pharmacies p
      INNER JOIN users u ON u.id = p.owner_id
    `;

    const params = [];

    if (search) {
      query += `
        WHERE p.name LIKE ?
        OR p.phone LIKE ?
        OR p.slug LIKE ?
        OR u.name LIKE ?
        OR u.email LIKE ?
      `;

      const term = `%${search}%`;
      params.push(term, term, term, term, term);
    }

    query += " ORDER BY p.created_at DESC";

    const result = await c.env.DB.prepare(query)
      .bind(...params)
      .all();

    const pharmacies = result.results || [];

    return c.json({
      success: true,
      total: pharmacies.length,
      pharmacies
    });

  } catch (error) {
    console.error("Admin pharmacy list error:", error);

    return c.json({
      success: false,
      message: "Unable to load pharmacies."
    }, 500);
  }
});

// GET SINGLE PHARMACY
adminPharmacies.get("/:id", async (c) => {
  try {
    const pharmacy = await c.env.DB.prepare(`
      SELECT
        p.*,
        u.name AS owner_name,
        u.email AS owner_email
      FROM pharmacies p
      INNER JOIN users u ON u.id = p.owner_id
      WHERE p.id = ?
    `).bind(c.req.param("id")).first();

    if (!pharmacy) {
      return c.json({
        success: false,
        message: "Pharmacy not found."
      }, 404);
    }

    return c.json({
      success: true,
      pharmacy
    });

  } catch (error) {
    console.error("Admin pharmacy detail error:", error);

    return c.json({
      success: false,
      message: "Unable to load pharmacy details."
    }, 500);
  }
});

// ACTIVATE / DEACTIVATE PHARMACY
adminPharmacies.patch("/:id/status", async (c) => {
  try {
    const body = await c.req.json();
    const isActive = body.is_active;

    if (typeof isActive !== "boolean") {
      return c.json({
        success: false,
        message: "is_active must be true or false."
      }, 400);
    }

    const result = await c.env.DB.prepare(`
      UPDATE pharmacies
      SET is_active = ?,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).bind(
      isActive ? 1 : 0,
      c.req.param("id")
    ).run();

    if (!result.meta?.changes) {
      return c.json({
        success: false,
        message: "Pharmacy not found."
      }, 404);
    }

    return c.json({
      success: true,
      message: `Pharmacy ${isActive ? "activated" : "deactivated"} successfully.`
    });

  } catch (error) {
    console.error("Admin pharmacy status error:", error);

    return c.json({
      success: false,
      message: "Unable to update pharmacy status."
    }, 500);
  }
});

export default adminPharmacies;
