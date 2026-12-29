import { Hono } from "hono";
import { protect, requireAdmin } from "../middleware/auth.js";

const plans = new Hono();

// Public: Get all active subscription plans
plans.get("/", async (c) => {
  const result = await c.env.DB.prepare(`
    SELECT id, name, monthly_price, features
    FROM plans
    WHERE is_active = 1 AND monthly_price > 0
    ORDER BY monthly_price ASC
  `).all();

  return c.json({
    success: true,
    plans: (result.results || []).map((plan) => ({
      ...plan,
      features: JSON.parse(plan.features || "[]")
    }))
  });
});

// Admin: Create a subscription plan
plans.post("/", protect, requireAdmin, async (c) => {
  const body = await c.req.json();

  const name = String(body.name || "").trim();
  const monthlyPrice = Number(body.monthly_price);
  const features = body.features;

  if (!name || !Array.isArray(features) ||
      !Number.isFinite(monthlyPrice) || monthlyPrice <= 0) {
    return c.json({
      success: false,
      message: "Valid name, positive monthly price, and features array are required."
    }, 400);
  }

  const id = crypto.randomUUID();

  try {
    await c.env.DB.prepare(`
      INSERT INTO plans (id, name, monthly_price, features)
      VALUES (?, ?, ?, ?)
    `).bind(id, name, monthlyPrice, JSON.stringify(features)).run();

    return c.json({
      success: true,
      message: "Plan created successfully.",
      id
    }, 201);
  } catch (error) {
    return c.json({
      success: false,
      message: "Could not create plan. The name may already exist."
    }, 409);
  }
});

// Admin: Update a subscription plan
plans.put("/:id", protect, requireAdmin, async (c) => {
  const body = await c.req.json();
  const id = c.req.param("id");

  const name = String(body.name || "").trim();
  const monthlyPrice = Number(body.monthly_price);
  const features = body.features;

  if (!name || !Array.isArray(features) ||
      !Number.isFinite(monthlyPrice) || monthlyPrice <= 0) {
    return c.json({
      success: false,
      message: "Valid name, positive monthly price, and features array are required."
    }, 400);
  }

  const result = await c.env.DB.prepare(`
    UPDATE plans
    SET name = ?, monthly_price = ?, features = ?,
        updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).bind(name, monthlyPrice, JSON.stringify(features), id).run();

  if (!result.meta.changes) {
    return c.json({
      success: false,
      message: "Plan not found."
    }, 404);
  }

  return c.json({
    success: true,
    message: "Plan updated successfully."
  });
});

// Admin: Activate or deactivate a plan
plans.patch("/:id/status", protect, requireAdmin, async (c) => {
  const id = c.req.param("id");
  const body = await c.req.json();

  if (typeof body.is_active !== "boolean") {
    return c.json({
      success: false,
      message: "is_active must be true or false."
    }, 400);
  }

  const result = await c.env.DB.prepare(`
    UPDATE plans
    SET is_active = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).bind(body.is_active ? 1 : 0, id).run();

  if (!result.meta.changes) {
    return c.json({
      success: false,
      message: "Plan not found."
    }, 404);
  }

  return c.json({
    success: true,
    message: "Plan status updated successfully."
  });
});

// Admin: View all plans, including inactive plans
plans.get("/admin/all", protect, requireAdmin, async (c) => {
  const result = await c.env.DB.prepare(`
    SELECT * FROM plans ORDER BY monthly_price ASC
  `).all();

  return c.json({
    success: true,
    plans: (result.results || []).map((plan) => ({
      ...plan,
      features: JSON.parse(plan.features || "[]")
    }))
  });
});

export default plans;
