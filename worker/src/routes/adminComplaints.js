import { Hono } from "hono";
import { protect, requireAdmin } from "../middleware/auth.js";

const adminComplaints = new Hono({ strict: false });
adminComplaints.use("*", protect, requireAdmin);

// ADMIN: View all complaints
adminComplaints.get("/", async (c) => {
  try {
    const result = await c.env.DB.prepare(`
      SELECT
        sc.*,
        u.name AS owner_name,
        u.email AS owner_email,
        ph.name AS pharmacy_name,
        ph.slug AS pharmacy_slug
      FROM support_complaints sc
      LEFT JOIN users u ON u.id = sc.user_id
      LEFT JOIN pharmacies ph ON ph.id = sc.pharmacy_id
      ORDER BY
        CASE sc.status WHEN 'open' THEN 0 WHEN 'in_progress' THEN 1 ELSE 2 END,
        sc.created_at DESC
      LIMIT 500
    `).all();

    return c.json({
      success: true,
      total: (result.results || []).length,
      complaints: result.results || []
    });
  } catch (error) {
    console.error("Admin complaints error:", error);
    return c.json({ success: false, message: "Unable to load complaints." }, 500);
  }
});

// ADMIN: Update complaint status and reply
adminComplaints.put("/:id", async (c) => {
  try {
    const id = c.req.param("id");
    const body = await c.req.json();
    const status = String(body.status || "").trim();
    const reply = String(body.admin_reply || "").trim();

    if (!["open", "in_progress", "resolved"].includes(status)) {
      return c.json({ success: false, message: "Invalid complaint status." }, 400);
    }

    if (reply.length > 4000) {
      return c.json({ success: false, message: "Reply is too long." }, 400);
    }

    const result = await c.env.DB.prepare(`
      UPDATE support_complaints
      SET status = ?, admin_reply = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).bind(status, reply, id).run();

    if (!result.meta?.changes) {
      return c.json({ success: false, message: "Complaint not found." }, 404);
    }

    return c.json({ success: true, message: "Complaint updated successfully." });
  } catch (error) {
    console.error("Complaint update error:", error);
    return c.json({ success: false, message: "Unable to update complaint." }, 500);
  }
});

export default adminComplaints;
