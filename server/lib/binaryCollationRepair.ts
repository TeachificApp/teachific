import { sql } from "drizzle-orm";
import { getDb } from "../db";

/**
 * Tables whose reviewed migrations (drizzle/0107-0117) create them as InnoDB with
 * binary collation, so ids and tokens compare exactly. Databases built from the
 * generated schema (the Railway move) got the server default collation instead,
 * and the payment ledger refuses to start ("Ledger bootstrap blocked: schema").
 */
export const COURSE360_BINARY_COLLATION_TABLES = [
  "course360_entitlement_sources", "course360_entitlement_targets", "course360_recurring_bindings",
  "course360_school_stripe_endpoints", "course360_builder_template_ownership",
  "course360_payment_app_subscriptions", "course360_payment_checkouts", "course360_payment_inbox",
  "course360_payment_locks", "course360_payment_manual_grants", "course360_payment_owner_claims",
  "course360_payment_slots", "course360_payment_trial_history",
  "course360_digital_bundle_slots", "course360_digital_bundle_reservations",
  "org_email_sending_settings", "lms_collection_publishing",
] as const;

/** Convert any of those tables that is not yet InnoDB + utf8mb4_bin. Returns the tables changed. */
export async function repairBinaryCollationTables(): Promise<string[]> {
  const db = await getDb();
  if (!db) return [];
  const result = await db.execute(sql`SELECT TABLE_NAME AS tableName, ENGINE AS engine, TABLE_COLLATION AS collationName
    FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()`);
  const rows = result[0] as unknown as Array<{ tableName: string; engine: string; collationName: string | null }>;
  const wanted = new Set<string>(COURSE360_BINARY_COLLATION_TABLES);
  const changed: string[] = [];
  for (const row of rows) {
    if (!wanted.has(row.tableName)) continue;
    if (row.engine === "InnoDB" && row.collationName === "utf8mb4_bin") continue;
    await db.execute(sql.raw(`ALTER TABLE \`${row.tableName}\` ENGINE=InnoDB, CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_bin`));
    changed.push(row.tableName);
  }
  return changed;
}
