-- A single authenticated room can claim the private mobile test.
CREATE TABLE dp_tnk_pilot_room (
  slot INTEGER PRIMARY KEY CHECK (slot=1),
  placement TEXT NOT NULL CHECK (length(placement) BETWEEN 1 AND 32),
  room_id TEXT NOT NULL REFERENCES dp_guardian_guest_rooms(id),
  clinic TEXT NOT NULL CHECK (length(clinic)=18),
  hospital_id TEXT NOT NULL,
  token TEXT NOT NULL CHECK (length(token)=35),
  consent_at_ms INTEGER NOT NULL CHECK (consent_at_ms>=0),
  UNIQUE (placement,room_id)
);
--> statement-breakpoint
CREATE TABLE dp_tnk_pilot_points (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  placement TEXT NOT NULL,
  seq_id TEXT NOT NULL CHECK (length(seq_id) BETWEEN 1 AND 50),
  room_id TEXT NOT NULL,
  points TEXT NOT NULL CHECK (length(points) BETWEEN 1 AND 19 AND points NOT GLOB '*[^0-9]*'),
  campaign_id TEXT NOT NULL CHECK (length(campaign_id) BETWEEN 1 AND 19 AND campaign_id NOT GLOB '*[^0-9]*'),
  payload_fingerprint TEXT NOT NULL CHECK (length(payload_fingerprint)=64),
  received_at_ms INTEGER NOT NULL CHECK (received_at_ms>=0),
  UNIQUE (placement,seq_id),
  FOREIGN KEY (placement,room_id) REFERENCES dp_tnk_pilot_room(placement,room_id)
);
--> statement-breakpoint
CREATE INDEX dp_tnk_pilot_points_room ON dp_tnk_pilot_points(room_id,id);
