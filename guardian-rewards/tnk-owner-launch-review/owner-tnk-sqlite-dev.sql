CREATE TABLE IF NOT EXISTS owner_trial_subject(
  placement TEXT NOT NULL, subject TEXT NOT NULL, room_id TEXT NOT NULL, actor_id TEXT NOT NULL,
  active INTEGER NOT NULL CHECK(active IN (0,1)), PRIMARY KEY(placement,subject),
  UNIQUE(placement,room_id,actor_id)
);
CREATE TABLE IF NOT EXISTS owner_trial_receipt(
  placement TEXT NOT NULL, seq TEXT NOT NULL, campaign TEXT NOT NULL, subject TEXT NOT NULL,
  room_id TEXT NOT NULL, points INTEGER NOT NULL CHECK(points=100),
  PRIMARY KEY(placement,seq), FOREIGN KEY (placement,subject) REFERENCES owner_trial_subject(placement,subject)
);