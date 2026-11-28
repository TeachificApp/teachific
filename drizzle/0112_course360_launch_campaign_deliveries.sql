-- Review only: not applied. No existing campaign/recipient deletion or backfill.
CREATE TABLE IF NOT EXISTS course360_launch_campaign_deliveries (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  org_id INT NOT NULL,
  campaign_id INT NOT NULL,
  email VARCHAR(320) NOT NULL,
  status ENUM('claimed','accepted','failed','uncertain') NOT NULL DEFAULT 'claimed',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  completed_at TIMESTAMP NULL,
  UNIQUE KEY course360_launch_campaign_delivery_recipient (campaign_id, email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
