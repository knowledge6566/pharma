
import { Hono } from "hono";
import { cors } from "hono/cors";

import auth from "./routes/auth.js";
import pharmacy from "./routes/pharmacy.js";
import products from "./routes/products.js";
import publicRoutes from "./routes/public.js";
import plans from "./routes/plans.js";
import adminPharmacies from "./routes/adminPharmacies.js";
import subscriptions from "./routes/subscriptions.js";
import analytics from "./routes/analytics.js";

import { protect } from "./middleware/auth.js";
import adminOwners from "./routes/adminOwners.js";
import adminPayments from "./routes/adminPayments.js";
import support from "./routes/support.js";
import adminComplaints from "./routes/adminComplaints.js";
import payments from "./routes/payments.js";
import razorpayWebhook from "./routes/razorpayWebhook.js";

const app = new Hono();

// CORS configuration
app.use(
  "*",
  cors({
    origin: [
      "http://localhost:5500",
      "http://127.0.0.1:5500",
      "http://localhost:5501",
      "http://127.0.0.1:5501",
      "http://localhost:8000",
      "http://127.0.0.1:8000",
      "http://localhost:8001",
      "http://127.0.0.1:8001",
      "https://knowledge6566.github.io",
      "https://mediweb.nishublogs.online"
    ],
    allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization"]
  })
);

// Home route
app.get("/", (c) =>
  c.json({
    success: true,
    message: "Welcome to MediWeb API",
    version: "1.0.0"
  })
);

// Health check
app.get("/api/health", (c) =>
  c.json({
    success: true,
    service: "MediWeb API",
    status: "Running"
  })
);

// Authentication
app.route("/api/auth", auth);

// Pharmacy management
app.route("/api/pharmacy", pharmacy);

// Product management
app.route("/api/products", products);

// Owner analytics
app.route("/api/pharmacy/analytics", analytics);

// Public pharmacy websites
app.route("/api/public", publicRoutes);

// Subscription plans
app.route("/api/plans", plans);

// Admin pharmacy management
app.route("/api/admin/pharmacies", adminPharmacies);

// Admin subscription management
app.route("/api/admin/subscriptions", subscriptions);
// Admin registered owners
app.route("/api/admin/owners", adminOwners);
app.route("/api/admin/payments", adminPayments);

// Razorpay payments
app.route("/api/razorpay/webhook", razorpayWebhook);
app.route("/api/payments", payments);
app.route("/api/support", support);
app.route("/api/admin/complaints", adminComplaints);

// Protected test route
app.get("/api/protected", protect, (c) =>
  c.json({
    success: true,
    message: "Authentication successful!",
    user: c.get("user")
  })
);

export default {
  async fetch(request, env, executionCtx) {
    return await app.fetch(request, env, executionCtx);
  }
};
