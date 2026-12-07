-- Isolated provider dashboard tests. No guardian or reward ledger references.
CREATE TABLE dp_tnk_dashboard_test_receipts (
  placement TEXT NOT NULL CHECK (length(placement) BETWEEN 1 AND 32),
  seq_id TEXT NOT NULL CHECK (length(seq_id) BETWEEN 1 AND 50),
  payload_fingerprint TEXT NOT NULL CHECK (length(payload_fingerprint)=64),
  received_at_ms INTEGER NOT NULL CHECK (received_at_ms>=0),
  PRIMARY KEY (placement,seq_id)
);
