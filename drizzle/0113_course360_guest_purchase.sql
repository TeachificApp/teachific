-- Review-only additive guest support. Parent owns application and metadata parity.
-- No ALTER, DROP, data modification, backfill, credential change or entitlement adoption.
CREATE TABLE IF NOT EXISTS course360_guest_purchases (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  org_id INT NOT NULL,
  recipient_email VARCHAR(320) NOT NULL,
  recipient_name VARCHAR(255) NOT NULL,
  gateway VARCHAR(32) NOT NULL,
  account_id VARCHAR(255) NOT NULL,
  endpoint_id VARCHAR(64) NULL,
  livemode INT NOT NULL,
  content_type VARCHAR(32) NOT NULL,
  content_id INT NOT NULL,
  content_slug VARCHAR(255) NOT NULL,
  spec TEXT NOT NULL,
  spec_hash VARCHAR(64) NOT NULL,
  amount_minor INT NOT NULL,
  currency VARCHAR(8) NOT NULL,
  session_id VARCHAR(255) NULL,
  session_url TEXT NULL,
  payment_intent_id VARCHAR(255) NULL,
  state VARCHAR(32) NOT NULL,
  accepted_user_id INT NULL,
  created_at TIMESTAMP NOT NULL,
  checkout_expires_at TIMESTAMP NOT NULL,
  claim_expires_at TIMESTAMP NOT NULL,
  paid_at TIMESTAMP NULL,
  accepted_at TIMESTAMP NULL,
  fulfilled_at TIMESTAMP NULL,
  UNIQUE KEY c360_guest_account_session_uq (account_id, livemode, session_id),
  KEY c360_guest_school_state_idx (org_id, state)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
CREATE TABLE IF NOT EXISTS course360_guest_proofs (
  token_hash VARCHAR(64) NOT NULL PRIMARY KEY,
  purchase_id VARCHAR(64) NOT NULL,
  recipient_hash VARCHAR(64) NOT NULL,
  spec_hash VARCHAR(64) NOT NULL,
  purpose VARCHAR(32) NOT NULL,
  created_at TIMESTAMP NOT NULL,
  expires_at TIMESTAMP NOT NULL,
  used_at TIMESTAMP NULL,
  KEY c360_guest_proof_purchase_idx (purchase_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
CREATE TABLE IF NOT EXISTS course360_guest_identity_locks (
  id VARCHAR(64) NOT NULL PRIMARY KEY
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
CREATE TABLE IF NOT EXISTS course360_guest_jobs (
  id VARCHAR(80) NOT NULL PRIMARY KEY,
  purchase_id VARCHAR(64) NOT NULL,
  kind VARCHAR(16) NOT NULL,
  state VARCHAR(16) NOT NULL,
  claim_token VARCHAR(64) NULL,
  lease_until TIMESTAMP NULL,
  attempts INT NOT NULL DEFAULT 0,
  next_attempt_at TIMESTAMP NOT NULL,
  last_error VARCHAR(64) NULL,
  created_at TIMESTAMP NOT NULL,
  completed_at TIMESTAMP NULL,
  UNIQUE KEY c360_guest_job_purchase_kind_uq (purchase_id, kind),
  KEY c360_guest_job_retry_idx (state, next_attempt_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
CREATE TABLE IF NOT EXISTS course360_guest_download_counters (
  id VARCHAR(80) NOT NULL PRIMARY KEY,
  purchase_id VARCHAR(64) NOT NULL,
  product_id INT NOT NULL,
  count INT NOT NULL DEFAULT 0,
  UNIQUE KEY c360_guest_download_purchase_product_uq (purchase_id, product_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
