CREATE TABLE IF NOT EXISTS support_complaints (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  pharmacy_id TEXT NOT NULL,
  category TEXT NOT NULL,
  subject TEXT NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  admin_reply TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (pharmacy_id) REFERENCES pharmacies(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_support_complaints_user
ON support_complaints(user_id);

CREATE INDEX IF NOT EXISTS idx_support_complaints_status
ON support_complaints(status);

CREATE INDEX IF NOT EXISTS idx_support_complaints_created
ON support_complaints(created_at);
