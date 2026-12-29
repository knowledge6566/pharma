
import { Hono } from "hono";
import { protect, requireAdmin } from "../middleware/auth.js";

const subscriptions = new Hono();

// All subscription management routes require admin access.
subscriptions.use("*", protect, requireAdmin);

// GET ALL SUBSCRIPTIONS
subscriptions.get("/", async (c) => {
  try {
    const result = await c.env.DB.prepare(`
      SELECT
        s.id,
        s.status,
        s.starts_at,
        s.ends_at,
        CASE
          WHEN s.status = 'trial'
            AND datetime(COALESCE(s.ends_at, datetime(s.starts_at, '+7 days'))) <= CURRENT_TIMESTAMP
          THEN 'expired'
          WHEN s.status = 'active'
            AND s.ends_at IS NOT NULL
            AND datetime(s.ends_at) <= CURRENT_TIMESTAMP
          THEN 'expired'
          ELSE s.status
        END AS effective_status,
        s.created_at,
        p.id AS pharmacy_id,
        p.name AS pharmacy_name,
        p.slug AS pharmacy_slug,
        u.name AS owner_name,
        u.email AS owner_email,
        pl.id AS plan_id,
        pl.name AS plan_name,
        pl.monthly_price
      FROM subscriptions s
      INNER JOIN pharmacies p ON p.id = s.pharmacy_id
      INNER JOIN users u ON u.id = p.owner_id
      LEFT JOIN plans pl ON pl.id = s.plan_id
      ORDER BY s.created_at DESC
    `).all();

    return c.json({
      success: true,
      total: result.results.length,
      subscriptions: result.results
    });

  } catch (error) {
    console.error("Subscription list error:", error);

    return c.json({
      success: false,
      message: "Unable to load subscriptions."
    }, 500);
  }
});

// UPDATE SUBSCRIPTION STATUS
subscriptions.patch("/:id/status", async (c) => {
  try {
    const { status } = await c.req.json();

    const allowedStatuses = [
      "trial",
      "active",
      "past_due",
      "cancelled"
    ];

    if (!allowedStatuses.includes(status)) {
      return c.json({
        success: false,
        message: "Invalid subscription status."
      }, 400);
    }

    const result = await c.env.DB.prepare(`
      UPDATE subscriptions
      SET status = ?,
          starts_at = CASE WHEN ? IN (?, ?) THEN CURRENT_TIMESTAMP ELSE starts_at END,
          ends_at = CASE
            WHEN ? = ? THEN datetime(CURRENT_TIMESTAMP, ?)
            WHEN ? = ? THEN datetime(CURRENT_TIMESTAMP, ?)
            ELSE ends_at
          END,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).bind(status, status, "active", "trial", status, "active", "+1 month", status, "trial", "+7 days", c.req.param("id")).run();

    if (!result.meta?.changes) {
      return c.json({
        success: false,
        message: "Subscription not found."
      }, 404);
    }

    return c.json({
      success: true,
      message: "Subscription status updated successfully."
    });

  } catch (error) {
    console.error("Subscription update error:", error);

    return c.json({
      success: false,
      message: "Unable to update subscription."
    }, 500);
  }
});

export default subscriptions;
