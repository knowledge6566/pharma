CREATE TABLE IF NOT EXISTS pharmacy_pharmacists (
  id TEXT PRIMARY KEY,
  pharmacy_id TEXT NOT NULL,
  name TEXT NOT NULL,
  registration_number TEXT NOT NULL DEFAULT '',
  photo_url TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (pharmacy_id) REFERENCES pharmacies(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_pharmacy_pharmacists_pharmacy
ON pharmacy_pharmacists(pharmacy_id);

INSERT INTO pharmacy_pharmacists (
  id,
  pharmacy_id,
  name,
  registration_number,
  photo_url
)
SELECT
  lower(hex(randomblob(16))),
  id,
  pharmacist_name,
  COALESCE(pharmacist_registration_number, ''),
  COALESCE(pharmacist_photo_url, '')
FROM pharmacies
WHERE
  (
    trim(COALESCE(pharmacist_name, '')) <> ''
    OR trim(COALESCE(pharmacist_registration_number, '')) <> ''
    OR trim(COALESCE(pharmacist_photo_url, '')) <> ''
  )
AND NOT EXISTS (
  SELECT 1
  FROM pharmacy_pharmacists existing
  WHERE existing.pharmacy_id = pharmacies.id
    AND existing.name = pharmacies.pharmacist_name
    AND existing.registration_number = COALESCE(pharmacies.pharmacist_registration_number, '')
    AND existing.photo_url = COALESCE(pharmacies.pharmacist_photo_url, '')
);
