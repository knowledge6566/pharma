import { Hono } from "hono";
import { protect, requireAdmin } from "../middleware/auth.js";

const adminPayments = new Hono({ strict: false });

adminPayments.use("*", protect, requireAdmin);

// GET ALL RAZORPAY PAYMENTS
adminPayments.get("/", async (c) => {
  try {
    const result = await c.env.DB.prepare(`
      SELECT
        pay.id,
        pay.razorpay_order_id,
        pay.razorpay_payment_id,
        pay.amount_paise,
        pay.currency,
        pay.status,
        pay.created_at,
        ph.name AS pharmacy_name,
        u.name AS owner_name,
        u.email AS owner_email,
        pl.name AS plan_name
      FROM payments pay
      LEFT JOIN pharmacies ph ON ph.id = pay.pharmacy_id
      LEFT JOIN users u ON u.id = ph.owner_id
      LEFT JOIN plans pl ON pl.id = pay.plan_id
      ORDER BY pay.created_at DESC
      LIMIT 500
    `).all();

    return c.json({
      success: true,
      total: (result.results || []).length,
      payments: result.results || []
    });
  } catch (error) {
    console.error("Admin payments error:", error);

    return c.json({
      success: false,
      message: "Unable to load payment records."
    }, 500);
  }
});

export default adminPayments;
