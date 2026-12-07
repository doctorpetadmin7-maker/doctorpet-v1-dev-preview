-- TNK WEB durable rewards. No balances, referrals or cash payouts are inferred.
-- Runtime stays disabled until TNK approval and all private configuration exist.
CREATE TABLE dp_tnk_participants (
  placement TEXT NOT NULL CHECK (length(placement) BETWEEN 1 AND 32),
  token TEXT NOT NULL CHECK (length(token)=35 AND token LIKE 'dp_%'),
  room_id TEXT NOT NULL REFERENCES dp_guardian_guest_rooms(id),
  clinic TEXT NOT NULL CHECK (length(clinic)=18),
  hospital_id TEXT NOT NULL,
  policy_version TEXT NOT NULL,
  consent_at_ms INTEGER NOT NULL CHECK (consent_at_ms>=0),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  PRIMARY KEY (placement,token),
  UNIQUE (placement,room_id)
);
--> statement-breakpoint
CREATE TABLE dp_tnk_receipts (
  provider TEXT NOT NULL DEFAULT 'tnk' CHECK (provider='tnk'),
  placement TEXT NOT NULL,
  seq_id TEXT NOT NULL CHECK (length(seq_id) BETWEEN 1 AND 50),
  participant_token TEXT NOT NULL,
  room_id TEXT NOT NULL REFERENCES dp_guardian_guest_rooms(id),
  clinic TEXT NOT NULL,
  hospital_id TEXT NOT NULL,
  policy_version TEXT NOT NULL,
  campaign_id TEXT NOT NULL CHECK (length(campaign_id) BETWEEN 1 AND 19 AND campaign_id NOT GLOB '*[^0-9]*' AND campaign_id<>'0'),
  publisher_won TEXT NOT NULL CHECK (length(publisher_won) BETWEEN 1 AND 19 AND publisher_won NOT GLOB '*[^0-9]*'),
  advertised_points TEXT NOT NULL CHECK (length(advertised_points) BETWEEN 1 AND 19 AND advertised_points NOT GLOB '*[^0-9]*'),
  paid_at_ms TEXT NOT NULL CHECK (length(paid_at_ms) BETWEEN 1 AND 19 AND paid_at_ms NOT GLOB '*[^0-9]*'),
  campaign_name TEXT NOT NULL CHECK (length(campaign_name) BETWEEN 1 AND 120),
  action_id INTEGER NOT NULL CHECK (action_id IN (0,1,2,4,5)),
  payload_fingerprint TEXT NOT NULL CHECK (length(payload_fingerprint)=64),
  received_at_ms INTEGER NOT NULL CHECK (received_at_ms>=0),
  state TEXT NOT NULL DEFAULT 'CREDITED' CHECK (state='CREDITED'),
  PRIMARY KEY (provider,placement,seq_id),
  FOREIGN KEY (placement,participant_token) REFERENCES dp_tnk_participants(placement,token)
);
--> statement-breakpoint
CREATE TABLE dp_tnk_point_ledger (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  provider TEXT NOT NULL DEFAULT 'tnk' CHECK (provider='tnk'),
  placement TEXT NOT NULL,
  seq_id TEXT NOT NULL,
  room_id TEXT NOT NULL REFERENCES dp_guardian_guest_rooms(id),
  points TEXT NOT NULL CHECK (length(points) BETWEEN 1 AND 19 AND points NOT GLOB '*[^0-9]*'),
  created_at_ms INTEGER NOT NULL CHECK (created_at_ms>=0),
  UNIQUE (provider,placement,seq_id),
  FOREIGN KEY (provider,placement,seq_id) REFERENCES dp_tnk_receipts(provider,placement,seq_id)
);
--> statement-breakpoint
CREATE INDEX dp_tnk_points_room ON dp_tnk_point_ledger(room_id,id);
--> statement-breakpoint
CREATE TABLE dp_tnk_hospital_attribution_pending (
  provider TEXT NOT NULL DEFAULT 'tnk' CHECK (provider='tnk'),
  placement TEXT NOT NULL,
  seq_id TEXT NOT NULL,
  hospital_id TEXT NOT NULL,
  clinic TEXT NOT NULL,
  publisher_won TEXT NOT NULL CHECK (length(publisher_won) BETWEEN 1 AND 19 AND publisher_won NOT GLOB '*[^0-9]*'),
  policy_version TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'PENDING_AGREEMENT' CHECK (state='PENDING_AGREEMENT'),
  created_at_ms INTEGER NOT NULL CHECK (created_at_ms>=0),
  PRIMARY KEY (provider,placement,seq_id),
  FOREIGN KEY (provider,placement,seq_id) REFERENCES dp_tnk_receipts(provider,placement,seq_id)
);
