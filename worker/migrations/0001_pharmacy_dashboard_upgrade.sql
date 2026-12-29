-- Pharmacy profile enhancements
ALTER TABLE pharmacies ADD COLUMN logo_url TEXT DEFAULT '';
ALTER TABLE pharmacies ADD COLUMN whatsapp TEXT DEFAULT '';
ALTER TABLE pharmacies ADD COLUMN gstin TEXT DEFAULT '';
ALTER TABLE pharmacies ADD COLUMN drug_license_number TEXT DEFAULT '';
ALTER TABLE pharmacies ADD COLUMN drug_license_type TEXT DEFAULT '';
ALTER TABLE pharmacies ADD COLUMN license_holder_name TEXT DEFAULT '';
ALTER TABLE pharmacies ADD COLUMN pharmacist_name TEXT DEFAULT '';
ALTER TABLE pharmacies ADD COLUMN pharmacist_registration_number TEXT DEFAULT '';
ALTER TABLE pharmacies ADD COLUMN pharmacist_photo_url TEXT DEFAULT '';
ALTER TABLE pharmacies ADD COLUMN google_maps_url TEXT DEFAULT '';
ALTER TABLE pharmacies ADD COLUMN opening_hours TEXT DEFAULT '';

-- Product catalogue enhancements
ALTER TABLE products ADD COLUMN brand TEXT DEFAULT '';
ALTER TABLE products ADD COLUMN generic_name TEXT DEFAULT '';
ALTER TABLE products ADD COLUMN strength TEXT DEFAULT '';
ALTER TABLE products ADD COLUMN dosage_form TEXT DEFAULT '';
ALTER TABLE products ADD COLUMN pack_size TEXT DEFAULT '';
ALTER TABLE products ADD COLUMN mrp REAL;

-- Website analytics
CREATE TABLE IF NOT EXISTS pharmacy_analytics (
  id TEXT PRIMARY KEY,
  pharmacy_id TEXT NOT NULL,
  product_id TEXT,
  event_type TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (pharmacy_id) REFERENCES pharmacies(id) ON DELETE CASCADE,
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_pharmacy_analytics_pharmacy
ON pharmacy_analytics(pharmacy_id);

CREATE INDEX IF NOT EXISTS idx_pharmacy_analytics_created
ON pharmacy_analytics(created_at);
