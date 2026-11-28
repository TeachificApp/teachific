-- AUTHORING ONLY. Apply through the owner's reviewed migration process before auth rollout.
-- Additive only: no account/token backfill, revocation, deletion, or user-column mutation.
CREATE TABLE IF NOT EXISTS course360_auth_state (
 user_id INT PRIMARY KEY, revision INT NOT NULL DEFAULT 0,
 revoked_before DATETIME(3) NULL, mailbox_pending BOOLEAN NOT NULL DEFAULT FALSE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
CREATE TABLE IF NOT EXISTS course360_auth_sessions (
 token_hash VARCHAR(64) PRIMARY KEY, user_id INT NOT NULL, revision INT NOT NULL,
 credential_tag VARCHAR(64) NOT NULL, actor_user_id INT NULL, actor_revision INT NULL,
 actor_credential_tag VARCHAR(64) NULL, created_at DATETIME(3) NOT NULL,
 expires_at DATETIME(3) NOT NULL, revoked_at DATETIME(3) NULL,
 INDEX course360_auth_session_user_idx (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
CREATE TABLE IF NOT EXISTS course360_auth_tokens (
 token_hash VARCHAR(64) PRIMARY KEY, user_id INT NOT NULL,
 purpose ENUM('verify_email','magic_login','reset_password','setup_password') NOT NULL,
 revision INT NOT NULL, credential_tag VARCHAR(64) NOT NULL, email VARCHAR(320) NOT NULL,
 redirect_to VARCHAR(512) NULL, created_at DATETIME(3) NOT NULL,
 expires_at DATETIME(3) NOT NULL, used_at DATETIME(3) NULL, revoked_at DATETIME(3) NULL,
 INDEX course360_auth_token_user_idx (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
CREATE TABLE IF NOT EXISTS course360_auth_limits (
 bucket VARCHAR(64) PRIMARY KEY, count INT NOT NULL DEFAULT 0, expires_at DATETIME(3) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
CREATE TABLE IF NOT EXISTS course360_auth_events (
 id VARCHAR(36) PRIMARY KEY, user_id INT NULL, method VARCHAR(40) NOT NULL,
 outcome VARCHAR(24) NOT NULL, reason VARCHAR(40) NOT NULL, identity_hash VARCHAR(64) NULL,
 ip_hash VARCHAR(64) NOT NULL, user_agent VARCHAR(255) NULL,
 created_at DATETIME(3) NOT NULL, retain_until DATETIME(3) NOT NULL,
 INDEX course360_auth_event_retention_idx (retain_until)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
