import { Hono } from "hono";
import { protect } from "../middleware/auth.js";

const payments = new Hono();

payments.use("*", protect);

function basicAuth(env) {
  return `Basic ${btoa(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`)}`;
}

async function verifySignature(orderId, paymentId, signature, secret) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );

  const digest = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(`${orderId}|${paymentId}`)
  );

  const expected = Array.from(new Uint8Array(digest))
    .map(byte => byte.toString(16).padStart(2, "0"))
    .join("");

  if (!/^[a-f0-9]{64}$/i.test(signature)) return false;

  const actual = signature.toLowerCase();

  let difference = 0;
  for (let i = 0; i < expected.length; i++) {
    difference |= expected.charCodeAt(i) ^ actual.charCodeAt(i);
  }

  return difference === 0;
}

// OWNER PAYMENT HISTORY
payments.get("/history", async (c) => {
  try {
    const user = c.get("user");

    const result = await c.env.DB.prepare(`
      SELECT
        pay.id,
        pay.razorpay_order_id,
        pay.razorpay_payment_id,
        pay.amount_paise,
        pay.currency,
        pay.status,
        pay.created_at,
        pl.name AS plan_name
      FROM payments pay
      INNER JOIN pharmacies ph ON ph.id = pay.pharmacy_id
      LEFT JOIN plans pl ON pl.id = pay.plan_id
      WHERE ph.owner_id = ?
      ORDER BY pay.created_at DESC
      LIMIT 100
    `).bind(user.id).all();

    return c.json({
      success: true,
      payments: result.results || []
    });
  } catch (error) {
    console.error("Payment history error:", error);
    return c.json({
      success: false,
      message: "Unable to load payment history."
    }, 500);
  }
});

// CREATE RAZORPAY ORDER
payments.post("/create-order", async (c) => {
  try {
    const env = c.env;
    const user = c.get("user");

    if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) {
      return c.json({
        success: false,
        message: "Razorpay is not configured."
      }, 503);
    }

    const body = await c.req.json();
    const planId = String(body.plan_id || "").trim();

    if (!planId) {
      return c.json({
        success: false,
        message: "Please select a subscription plan."
      }, 400);
    }

    const pharmacy = await env.DB.prepare(`
      SELECT p.id AS pharmacy_id, s.id AS subscription_id
      FROM pharmacies p
      LEFT JOIN subscriptions s ON s.pharmacy_id = p.id
      WHERE p.owner_id = ?
      ORDER BY s.created_at DESC
      LIMIT 1
    `).bind(user.id).first();

    if (!pharmacy) {
      return c.json({
        success: false,
        message: "Create your pharmacy profile first."
      }, 404);
    }

    if (!pharmacy.subscription_id) {
      return c.json({
        success: false,
        message: "No subscription record found for this pharmacy."
      }, 409);
    }

    const plan = await env.DB.prepare(`
      SELECT id, name, monthly_price
      FROM plans
      WHERE id = ? AND is_active = 1 AND monthly_price > 0
    `).bind(planId).first();

    if (!plan) {
      return c.json({
        success: false,
        message: "Selected plan is unavailable."
      }, 400);
    }

    const amountPaise = Math.round(Number(plan.monthly_price) * 100);

    if (!Number.isSafeInteger(amountPaise) || amountPaise <= 0) {
      return c.json({
        success: false,
        message: "Invalid subscription amount."
      }, 400);
    }

    const receipt = `mw_${crypto.randomUUID().replace(/-/g, "").slice(0, 28)}`;

    const razorpayResponse = await fetch(
      "https://api.razorpay.com/v1/orders",
      {
        method: "POST",
        headers: {
          Authorization: basicAuth(env),
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          amount: amountPaise,
          currency: "INR",
          receipt,
          notes: {
            pharmacy_id: pharmacy.pharmacy_id,
            plan_id: plan.id
          }
        })
      }
    );

    const order = await razorpayResponse.json();

    if (!razorpayResponse.ok || !order.id) {
      console.error("Razorpay order creation failed:", order);
      return c.json({
        success: false,
        message: "Unable to create Razorpay order."
      }, 502);
    }

    const paymentId = crypto.randomUUID();

    await env.DB.prepare(`
      INSERT INTO payments (
        id, pharmacy_id, plan_id, subscription_id,
        razorpay_order_id, amount_paise, currency, status
      )
      VALUES (?, ?, ?, ?, ?, ?, 'INR', 'created')
    `).bind(
      paymentId,
      pharmacy.pharmacy_id,
      plan.id,
      pharmacy.subscription_id,
      order.id,
      amountPaise
    ).run();

    return c.json({
      success: true,
      key_id: env.RAZORPAY_KEY_ID,
      order_id: order.id,
      amount: amountPaise,
      currency: "INR",
      plan_name: plan.name
    });

  } catch (error) {
    console.error("Create payment order error:", error);
    return c.json({
      success: false,
      message: "Unable to start payment."
    }, 500);
  }
});


// VERIFY AND RECORD FAILED RAZORPAY PAYMENT
payments.post("/mark-failed", async (c) => {
  try {
    const env = c.env;
    const user = c.get("user");

    if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) {
      return c.json({
        success: false,
        message: "Razorpay is not configured."
      }, 503);
    }

    const body = await c.req.json();
    const orderId = String(body.razorpay_order_id || "").trim();
    const paymentId = String(body.razorpay_payment_id || "").trim();

    if (!orderId || !paymentId) {
      return c.json({
        success: false,
        message: "Payment failure details are incomplete."
      }, 400);
    }

    const payment = await env.DB.prepare(`
      SELECT pay.*
      FROM payments pay
      INNER JOIN pharmacies pharmacy ON pharmacy.id = pay.pharmacy_id
      WHERE pay.razorpay_order_id = ?
        AND pharmacy.owner_id = ?
    `).bind(orderId, user.id).first();

    if (!payment) {
      return c.json({
        success: false,
        message: "Payment order not found."
      }, 404);
    }

    if (payment.status === "paid") {
      return c.json({
        success: false,
        message: "This payment has already been completed."
      }, 409);
    }

    const response = await fetch(
      `https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`,
      {
        headers: {
          Authorization: basicAuth(env)
        }
      }
    );

    const razorpayPayment = await response.json();

    if (!response.ok) {
      console.error("Razorpay failed-payment lookup error:", razorpayPayment);
      return c.json({
        success: false,
        message: "Unable to confirm payment status with Razorpay."
      }, 502);
    }

    if (
      razorpayPayment.id !== paymentId ||
      razorpayPayment.order_id !== orderId ||
      Number(razorpayPayment.amount) !== payment.amount_paise ||
      razorpayPayment.currency !== payment.currency ||
      razorpayPayment.status !== "failed"
    ) {
      return c.json({
        success: false,
        message: "Razorpay has not confirmed this payment as failed."
      }, 409);
    }

    const update = await env.DB.prepare(`
      UPDATE payments
      SET status = 'failed',
          razorpay_payment_id = ?,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
        AND status IN ('created', 'failed')
    `).bind(paymentId, payment.id).run();

    if (!update.meta?.changes) {
      return c.json({
        success: false,
        message: "Payment status could not be updated."
      }, 409);
    }

    return c.json({
      success: true,
      message: "Failed payment recorded."
    });
  } catch (error) {
    console.error("Failed payment tracking error:", error);
    return c.json({
      success: false,
      message: "Unable to record failed payment."
    }, 500);
  }
});

// VERIFY PAYMENT AND ACTIVATE SUBSCRIPTION
payments.post("/verify", async (c) => {
  try {
    const env = c.env;
    const user = c.get("user");

    if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) {
      return c.json({
        success: false,
        message: "Razorpay is not configured."
      }, 503);
    }

    const body = await c.req.json();

    const orderId = String(body.razorpay_order_id || "").trim();
    const paymentId = String(body.razorpay_payment_id || "").trim();
    const signature = String(body.razorpay_signature || "").trim();

    if (!orderId || !paymentId || !signature) {
      return c.json({
        success: false,
        message: "Payment verification details are incomplete."
      }, 400);
    }

    const payment = await env.DB.prepare(`
      SELECT
        pay.*,
        pharmacy.owner_id
      FROM payments pay
      INNER JOIN pharmacies pharmacy ON pharmacy.id = pay.pharmacy_id
      WHERE pay.razorpay_order_id = ?
        AND pharmacy.owner_id = ?
    `).bind(orderId, user.id).first();

    if (!payment) {
      return c.json({
        success: false,
        message: "Payment order not found."
      }, 404);
    }

    const validSignature = await verifySignature(
      orderId,
      paymentId,
      signature,
      env.RAZORPAY_KEY_SECRET
    );

    if (!validSignature) {
      return c.json({
        success: false,
        message: "Payment signature verification failed."
      }, 400);
    }

    if (
      payment.status === "paid" &&
      payment.razorpay_payment_id === paymentId
    ) {
      // Continue below so an interrupted subscription update can be recovered.
    } else if (!["created", "failed"].includes(payment.status)) {
      return c.json({
        success: false,
        message: "This payment order has already been processed."
      }, 409);
    }

    const paymentResponse = await fetch(
      `https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`,
      {
        headers: {
          Authorization: basicAuth(env)
        }
      }
    );

    const razorpayPayment = await paymentResponse.json();

    if (!paymentResponse.ok) {
      console.error("Razorpay payment lookup failed:", razorpayPayment);
      return c.json({
        success: false,
        message: "Unable to verify payment with Razorpay."
      }, 502);
    }

    if (
      razorpayPayment.order_id !== orderId ||
      Number(razorpayPayment.amount) !== payment.amount_paise ||
      razorpayPayment.currency !== "INR" ||
      razorpayPayment.status !== "captured" ||
      razorpayPayment.captured !== true
    ) {
      return c.json({
        success: false,
        message: "Payment is not captured or payment details do not match."
      }, 409);
    }

    if (payment.status !== "paid") {
      const update = await env.DB.prepare(`
        UPDATE payments
        SET status = 'paid',
            razorpay_payment_id = ?,
            signature_verified = 1,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
          AND status IN ('created', 'failed')
      `).bind(paymentId, payment.id).run();

      if (!update.meta?.changes) {
        const latest = await env.DB.prepare(
          "SELECT status, razorpay_payment_id FROM payments WHERE id = ?"
        ).bind(payment.id).first();

        if (
          latest?.status !== "paid" ||
          latest?.razorpay_payment_id !== paymentId
        ) {
          return c.json({
            success: false,
            message: "Payment has already been processed."
          }, 409);
        }
      }
    }

    const subscriptionUpdate = await env.DB.prepare(`
      UPDATE subscriptions
      SET plan_id = ?,
          status = 'active',
          starts_at = CASE
            WHEN provider_reference = ? THEN starts_at
            ELSE CURRENT_TIMESTAMP
          END,
          ends_at = CASE
            WHEN provider_reference = ? THEN ends_at
            ELSE datetime(CURRENT_TIMESTAMP, '+1 month')
          END,
          provider_reference = ?,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND pharmacy_id = ?
    `).bind(
      payment.plan_id,
      paymentId,
      paymentId,
      paymentId,
      payment.subscription_id,
      payment.pharmacy_id
    ).run();

    if (!subscriptionUpdate.meta?.changes) {
      return c.json({
        success: false,
        message: "Payment received, but subscription update needs attention. Please contact support."
      }, 500);
    }

    return c.json({
      success: true,
      message: "Payment verified. Your subscription is now active."
    });

  } catch (error) {
    console.error("Payment verification error:", error);
    return c.json({
      success: false,
      message: "Unable to verify payment."
    }, 500);
  }
});

export default payments;
