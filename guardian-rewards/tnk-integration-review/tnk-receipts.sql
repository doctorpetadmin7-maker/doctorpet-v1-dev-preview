-- Review-only D1/SQLite schema. Do not apply to a live database.
CREATE TABLE dp_tnk_review_participants (
  placement TEXT NOT NULL,
  token TEXT NOT NULL,
  test_subject TEXT NOT NULL CHECK(test_subject LIKE 'test:%'),
  hospital_id TEXT CHECK(hospital_id IS NULL OR hospital_id LIKE 'test:%'),
  referrer_id TEXT CHECK(referrer_id IS NULL OR referrer_id LIKE 'test:%'),
  policy_version TEXT NOT NULL,
  active INTEGER NOT NULL CHECK(active IN (0,1)),
  PRIMARY KEY(placement, token),
  CHECK(referrer_id IS NULL OR (hospital_id IS NOT NULL AND referrer_id <> hospital_id))
);
CREATE TABLE dp_tnk_review_receipts (
  placement TEXT NOT NULL,
  seq_id TEXT NOT NULL,
  token TEXT NOT NULL,
  campaign_id TEXT NOT NULL,
  publisher_won TEXT NOT NULL,
  advertised_points TEXT NOT NULL,
  test_subject TEXT NOT NULL,
  hospital_id TEXT,
  referrer_id TEXT,
  policy_version TEXT NOT NULL,
  received_at_ms INTEGER NOT NULL,
  state TEXT NOT NULL DEFAULT 'REVIEW_ONLY' CHECK(state='REVIEW_ONLY'),
  PRIMARY KEY(placement, seq_id),
  FOREIGN KEY(placement, token) REFERENCES dp_tnk_review_participants(placement, token)
);
CREATE INDEX dp_tnk_review_receipts_subject ON dp_tnk_review_receipts(test_subject, received_at_ms);
