CREATE TABLE IF NOT EXISTS owner_tnk_test_subject (
  placement TEXT NOT NULL,
  subject TEXT NOT NULL,
  person_id TEXT NOT NULL,
  hospital_id TEXT NOT NULL,
  room_id TEXT NOT NULL,
  PRIMARY KEY (placement, subject),
  UNIQUE (placement, person_id, hospital_id, room_id),
  UNIQUE (placement, subject, room_id)
);
CREATE TABLE IF NOT EXISTS owner_tnk_test_receipt (
  placement TEXT NOT NULL,
  transaction_id TEXT NOT NULL,
  campaign TEXT NOT NULL,
  subject TEXT NOT NULL,
  owner_room_id TEXT NOT NULL,
  points INTEGER NOT NULL CHECK (points = 100),
  PRIMARY KEY (placement, transaction_id),
  UNIQUE (placement, subject, campaign),
  FOREIGN KEY (placement, subject, owner_room_id)
     REFERENCES owner_tnk_test_subject(placement, subject, room_id)
);
