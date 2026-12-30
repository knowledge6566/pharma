import { Hono } from "hono";

const webhook = new Hono();

async function verifyWebhookSignature(body, signature, secret) {
  if (!secret || !/^[a-f0-9]{64}$/i.test(signature || "")) {
    return false;
  }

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
    new TextEncoder().encode(body)
  );

  const expected = Array.from(new Uint8Array(digest))
    .map(byte => byte.toString(16).padStart(2, "0"))
    .join("");

  const actual = signature.toLowerCase();

  let difference = 0;
  for (let i = 0; i < expected.length; i++) {
    difference |= expected.charCodeAt(i) ^ actual.charCodeAt(i);
  }

  return difference === 0;
}

webhook.post("/", async (c) => {
  try {
    const env = c.env;
    const secret = env.RAZORPAY_WEBHOOK_SECRET;

    if (!secret) {
      console.error("Razorpay webhook secret is not configured.");
      return c.json({ success: false }, 503);
    }

    // Read the original raw body before parsing JSON.
    const rawBody = await c.req.text();
    const signature = c.req.header("x-razorpay-signature") || "";
    const eventId = c.req.header("x-razorpay-event-id") || "";

    const valid = await verifyWebhookSignature(
      rawBody,
      signature,
      secret
    );

    if (!valid) {
      return c.json({
        success: false,
        message: "Invalid webhook signature."
      }, 400);
    }

    if (!eventId) {
      return c.json({
        success: false,
        message: "Missing webhook event ID."
      }, 400);
    }

    let body;

    try {
      body = JSON.parse(rawBody);
    } catch {
      return c.json({
        success: false,
        message: "Invalid webhook JSON."
      }, 400);
    }

    const eventType = body.event;

    if (!["payment.captured", "payment.failed"].includes(eventType)) {
      return c.json({
        success: true,
        message: "Event ignored."
      });
    }

    // Ignore events that have already been processed.
    const existingEvent = await env.DB.prepare(
      "SELECT event_id FROM razorpay_webhook_events WHERE event_id = ?"
    ).bind(eventId).first();

    if (existingEvent) {
      return c.json({
        success: true,
        message: "Duplicate event ignored."
      });
    }

    const razorpayPayment = body.payload?.payment?.entity;
    const orderId = razorpayPayment?.order_id;
    const paymentId = razorpayPayment?.id;

    if (!orderId || !paymentId) {
      return c.json({
        success: false,
        message: "Payment details missing from webhook."
      }, 400);
    }

    const payment = await env.DB.prepare(`
      SELECT *
      FROM payments
      WHERE razorpay_order_id = ?
    `).bind(orderId).first();

    if (!payment) {
      return c.json({
        success: false,
        message: "Payment order not found."
      }, 404);
    }

    if (
      Number(razorpayPayment.amount) !== payment.amount_paise ||
      razorpayPayment.currency !== payment.currency
    ) {
      return c.json({
        success: false,
        message: "Payment amount or currency mismatch."
      }, 409);
    }

    if (eventType === "payment.captured") {
      if (
        razorpayPayment.status !== "captured" ||
        razorpayPayment.captured !== true
      ) {
        return c.json({
          success: false,
          message: "Payment is not captured."
        }, 409);
      }

      if (
        payment.status === "paid" &&
        payment.razorpay_payment_id !== paymentId
      ) {
        return c.json({
          success: false,
          message: "A different payment is already recorded."
        }, 409);
      }

      if (!payment.subscription_id) {
        return c.json({
          success: false,
          message: "Subscription record not found."
        }, 409);
      }

      const paymentUpdate = await env.DB.prepare(`
        UPDATE payments
        SET status = 'paid',
            razorpay_payment_id = ?,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
          AND (
            status IN ('created', 'failed')
            OR (status = 'paid' AND razorpay_payment_id = ?)
          )
      `).bind(paymentId, payment.id, paymentId).run();

      if (!paymentUpdate.meta?.changes) {
        const latest = await env.DB.prepare(
          "SELECT status, razorpay_payment_id FROM payments WHERE id = ?"
        ).bind(payment.id).first();

        if (
          latest?.status !== "paid" ||
          latest?.razorpay_payment_id !== paymentId
        ) {
          return c.json({
            success: false,
            message: "Payment status could not be updated."
          }, 409);
        }
      }

      // Same payment ID must never extend the subscription twice.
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
          message: "Subscription activation needs attention."
        }, 500);
      }
    }

    if (eventType === "payment.failed") {
      if (razorpayPayment.status !== "failed") {
        return c.json({
          success: false,
          message: "Payment is not marked failed."
        }, 409);
      }

      // Never downgrade a payment that has already succeeded.
      if (payment.status !== "paid") {
        await env.DB.prepare(`
          UPDATE payments
          SET status = 'failed',
              razorpay_payment_id = ?,
              updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
            AND status IN ('created', 'failed')
        `).bind(paymentId, payment.id).run();
      }
    }

    // Save the event only after successful processing.
    await env.DB.prepare(`
      INSERT OR IGNORE INTO razorpay_webhook_events
        (event_id, event_type)
      VALUES (?, ?)
    `).bind(eventId, eventType).run();

    return c.json({
      success: true,
      message: "Webhook processed."
    });

  } catch (error) {
    console.error("Razorpay webhook error:", error);

    return c.json({
      success: false,
      message: "Webhook processing failed."
    }, 500);
  }
});

export default webhook;
