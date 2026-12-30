CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  pharmacy_id TEXT NOT NULL,
  plan_id TEXT NOT NULL,
  subscription_id TEXT,
  razorpay_order_id TEXT NOT NULL UNIQUE,
  razorpay_payment_id TEXT UNIQUE,
  amount_paise INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'INR',
  status TEXT NOT NULL DEFAULT 'created'
    CHECK(status IN ('created', 'paid', 'failed')),
  signature_verified INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (pharmacy_id) REFERENCES pharmacies(id) ON DELETE CASCADE,
  FOREIGN KEY (plan_id) REFERENCES plans(id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_payments_pharmacy
ON payments(pharmacy_id);

CREATE INDEX IF NOT EXISTS idx_payments_status
ON payments(status);
