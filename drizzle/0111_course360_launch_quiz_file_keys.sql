-- Review only: not applied by the launch-repair task. No backfill or account/token mutation.
-- Preserve the existing JWT_SECRET; changing it requires a separately reviewed key rotation/re-encryption plan.
CREATE TABLE IF NOT EXISTS course360_launch_quiz_file_keys (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  org_id INT NOT NULL,
  user_id INT NOT NULL,
  encrypted_key VARCHAR(512) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY course360_launch_quiz_key_identity (org_id, user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
