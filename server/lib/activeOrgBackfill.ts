import { sql } from "drizzle-orm";
import { getDb } from "../db";

/**
 * Give every school member who has no saved school selection (user_active_org)
 * one: their administrator school first, otherwise their lowest school id.
 *
 * Many screens (course authoring, media, reporting) require a saved selection,
 * but school admins with a single school never pick one, so those screens said
 * "Choose an active organization". Only inactive schools are skipped; existing
 * selections are never changed. Safe to run repeatedly.
 */
export async function backfillActiveOrganizations(): Promise<number> {
  const db = await getDb();
  if (!db) return 0;
  const [result] = await db.execute(sql`
    INSERT IGNORE INTO user_active_org (userId, orgId)
    SELECT m.userId,
      CAST(SUBSTRING_INDEX(GROUP_CONCAT(m.orgId ORDER BY (m.role IN ('org_super_admin', 'org_admin')) DESC, m.orgId ASC), ',', 1) AS UNSIGNED)
    FROM org_members m
    INNER JOIN organizations o ON o.id = m.orgId AND o.isActive = 1
    LEFT JOIN user_active_org a ON a.userId = m.userId
    WHERE a.userId IS NULL
    GROUP BY m.userId
  `);
  return Number((result as any)?.affectedRows ?? 0);
}
