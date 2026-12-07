-- Appang NAS test participation for one authenticated guardian room.
CREATE TABLE dp_appang_pilot_room (
  slot INTEGER PRIMARY KEY CHECK (slot=1),
  room_id TEXT NOT NULL UNIQUE REFERENCES dp_guardian_guest_rooms(id),
  clinic TEXT NOT NULL CHECK (length(clinic)=18 AND clinic NOT GLOB '*[^0-9]*'),
  hospital_id TEXT NOT NULL,
  token TEXT NOT NULL UNIQUE CHECK (length(token)=35 AND substr(token,1,3)='ap_' AND substr(token,4) NOT GLOB '*[^0-9a-f]*'),
  consent_at_ms INTEGER NOT NULL CHECK (consent_at_ms>=0)
);
--> statement-breakpoint
CREATE TABLE dp_appang_pilot_receipts (
  seq_id TEXT PRIMARY KEY NOT NULL CHECK (length(seq_id) BETWEEN 1 AND 128),
  room_id TEXT NOT NULL REFERENCES dp_appang_pilot_room(room_id),
  ad_id TEXT NOT NULL CHECK (length(ad_id) BETWEEN 1 AND 128),
  publisher_won TEXT NOT NULL CHECK (length(publisher_won) BETWEEN 1 AND 19 AND publisher_won NOT GLOB '*[^0-9]*'),
  points TEXT NOT NULL CHECK (length(points) BETWEEN 1 AND 19 AND points NOT GLOB '*[^0-9]*'),
  received_at_ms INTEGER NOT NULL CHECK (received_at_ms>=0)
);
--> statement-breakpoint
CREATE TABLE dp_appang_pilot_points (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  seq_id TEXT NOT NULL UNIQUE REFERENCES dp_appang_pilot_receipts(seq_id),
  room_id TEXT NOT NULL REFERENCES dp_appang_pilot_room(room_id),
  ad_id TEXT NOT NULL,
  publisher_won TEXT NOT NULL,
  points TEXT NOT NULL,
  received_at_ms INTEGER NOT NULL,
  UNIQUE (room_id,ad_id)
);
--> statement-breakpoint
CREATE INDEX dp_appang_pilot_points_room ON dp_appang_pilot_points(room_id,id);
