-- Add anonymous browser visitor tracking to pharmacy analytics.
ALTER TABLE pharmacy_analytics ADD COLUMN visitor_id TEXT;

CREATE INDEX IF NOT EXISTS idx_pharmacy_analytics_pharmacy_visitor
ON pharmacy_analytics(pharmacy_id, visitor_id);
