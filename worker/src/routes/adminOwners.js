import { Hono } from "hono";
import { protect, requireAdmin } from "../middleware/auth.js";

const adminOwners = new Hono();

// Only administrators can access this API.
adminOwners.use("*", protect, requireAdmin);

// GET ALL REGISTERED OWNERS
adminOwners.get("/", async (c) => {
  try {
    const search = (c.req.query("search") || "").trim();

    let query = `
      SELECT
        u.id,
        u.name,
        u.email,
        u.created_at,
        p.id AS pharmacy_id,
        p.name AS pharmacy_name,
        p.slug AS pharmacy_slug,
        p.is_active AS pharmacy_active
      FROM users u
      LEFT JOIN pharmacies p ON p.owner_id = u.id
      WHERE u.role = 'owner'
    `;

    const params = [];

    if (search) {
      query += `
        AND (
          u.name LIKE ?
          OR u.email LIKE ?
          OR p.name LIKE ?
        )
      `;

      const term = `%${search}%`;
      params.push(term, term, term);
    }

    query += " ORDER BY u.created_at DESC";

    const result = await c.env.DB
      .prepare(query)
      .bind(...params)
      .all();

    const owners = result.results || [];

    return c.json({
      success: true,
      total: owners.length,
      owners
    });

  } catch (error) {
    console.error("Admin owners list error:", error);

    return c.json({
      success: false,
      message: "Unable to load registered owners."
    }, 500);
  }
});

export default adminOwners;
