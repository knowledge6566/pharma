import { Hono } from "hono";
import { protect } from "../middleware/auth.js";

const support = new Hono();
support.use("*", protect);

// OWNER: Submit a complaint
support.post("/", async (c) => {
  try {
    const user = c.get("user");
    const body = await c.req.json();

    const category = String(body.category || "").trim();
    const subject = String(body.subject || "").trim();
    const message = String(body.message || "").trim();

    const allowed = ["Payment", "Account & Login", "Website", "Products & Images", "Technical", "Other"];

    if (!allowed.includes(category)) {
      return c.json({ success: false, message: "Select a valid complaint category." }, 400);
    }

    if (subject.length < 4 || subject.length > 120) {
      return c.json({ success: false, message: "Subject must be 4–120 characters." }, 400);
    }

    if (message.length < 10 || message.length > 4000) {
      return c.json({ success: false, message: "Description must be 10–4000 characters." }, 400);
    }

    const pharmacy = await c.env.DB.prepare(
      "SELECT id FROM pharmacies WHERE owner_id = ?"
    ).bind(user.id).first();

    if (!pharmacy) {
      return c.json({ success: false, message: "Create your pharmacy profile first." }, 404);
    }

    const id = crypto.randomUUID();

    await c.env.DB.prepare(`
      INSERT INTO support_complaints
      (id, user_id, pharmacy_id, category, subject, message)
      VALUES (?, ?, ?, ?, ?, ?)
    `).bind(id, user.id, pharmacy.id, category, subject, message).run();

    return c.json({
      success: true,
      message: "Your complaint has been submitted successfully.",
      complaint_id: id
    }, 201);
  } catch (error) {
    console.error("Complaint submission error:", error);
    return c.json({ success: false, message: "Unable to submit complaint." }, 500);
  }
});

// OWNER: View only their own complaints
support.get("/", async (c) => {
  try {
    const user = c.get("user");

    const result = await c.env.DB.prepare(`
      SELECT id, category, subject, message, status, admin_reply, created_at, updated_at
      FROM support_complaints
      WHERE user_id = ?
      ORDER BY created_at DESC
      LIMIT 100
    `).bind(user.id).all();

    return c.json({ success: true, complaints: result.results || [] });
  } catch (error) {
    console.error("Owner complaints error:", error);
    return c.json({ success: false, message: "Unable to load complaints." }, 500);
  }
});

export default support;
