-- Parent review/application only. Exact additive durable new-family signed school Inbox.
CREATE TABLE course360_continuation_school_inbox (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  org_id INT NOT NULL,
  endpoint_id VARCHAR(64) NOT NULL,
  account_id VARCHAR(255) NOT NULL,
  livemode INT NOT NULL,
  event_id VARCHAR(255) NOT NULL,
  payload_hash VARCHAR(64) NOT NULL,
  event_type VARCHAR(80) NOT NULL,
  state VARCHAR(16) NOT NULL,
  created_at TIMESTAMP NOT NULL,
  completed_at TIMESTAMP NULL,
  UNIQUE KEY c360_cont_school_event_uq (endpoint_id, account_id, livemode, event_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
