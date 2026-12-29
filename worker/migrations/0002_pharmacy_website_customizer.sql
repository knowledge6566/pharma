-- MediWeb Pharmacy Website Customizer
-- Each pharmacy gets its own independent website settings.

CREATE TABLE IF NOT EXISTS pharmacy_website_settings (
  id TEXT PRIMARY KEY,
  pharmacy_id TEXT NOT NULL UNIQUE,

  theme TEXT NOT NULL DEFAULT 'classic',

  primary_color TEXT NOT NULL DEFAULT '#13866c',
  secondary_color TEXT NOT NULL DEFAULT '#0d6654',
  accent_color TEXT NOT NULL DEFAULT '#e9f7f2',

  hero_title TEXT NOT NULL DEFAULT 'Healthcare you can trust. Every single day.',
  hero_subtitle TEXT NOT NULL DEFAULT 'Your trusted neighbourhood pharmacy.',
  hero_banner_url TEXT NOT NULL DEFAULT '',

  about_text TEXT NOT NULL DEFAULT '',

  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

  FOREIGN KEY (pharmacy_id)
    REFERENCES pharmacies(id)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_website_settings_pharmacy
ON pharmacy_website_settings(pharmacy_id);

-- Create default settings for pharmacies that already exist.
INSERT INTO pharmacy_website_settings (
  id,
  pharmacy_id,
  about_text
)
SELECT
  lower(hex(randomblob(16))),
  id,
  COALESCE(description, '')
FROM pharmacies;
