-- Apply only to the configured care database, after verification. New table; no existing data changes.
CREATE TABLE IF NOT EXISTS dp_guardian_guest_rooms (
  id TEXT PRIMARY KEY CHECK(length(id)=37),
  clinic TEXT NOT NULL CHECK(length(clinic)=18 AND clinic NOT GLOB '*[^0-9]*'),
  hospital_id TEXT NOT NULL,
  token_hash TEXT NOT NULL CHECK(length(token_hash)=64),
  guardian_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  pet_name TEXT NOT NULL,
  species TEXT NOT NULL CHECK(species IN ('dog','cat','other')),
  notice_version INTEGER NOT NULL CHECK(notice_version>0),
  notice_digest TEXT NOT NULL CHECK(length(notice_digest)=64),
  created_at INTEGER NOT NULL,
  UNIQUE(clinic, token_hash)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS dp_guest_owner_list ON dp_guardian_guest_rooms (hospital_id, clinic, created_at DESC, id DESC);
--> statement-breakpoint
CREATE TABLE dp_guardian_guest_rate (key TEXT PRIMARY KEY, window INTEGER NOT NULL, count INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX dp_guardian_guest_rate_expiry ON dp_guardian_guest_rate(window);
