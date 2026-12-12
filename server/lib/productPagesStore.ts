/**
 * Two-page storage (public sales page + buyers-only page + SEO) for products
 * whose own table has no place for them. Each product kind gets its own
 * self-installing table, so deploys need no manual migration.
 */
import { sql } from "drizzle-orm";

export type ProductPageRow = {
  salesBlocks: string | null;
  memberBlocks: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
  seoImage: string | null;
};

export type ProductBlock = { id: string; type: string; data: Record<string, unknown> };

/** Blocks are stored as JSON; anything malformed reads back as an empty page. */
export function parseProductBlocks(value: unknown): ProductBlock[] {
  if (!value) return [];
  try {
    const parsed = typeof value === "string" ? JSON.parse(value) : value;
    return Array.isArray(parsed)
      ? parsed.filter((b: any) => b && typeof b.id === "string" && typeof b.type === "string" && b.data && typeof b.data === "object")
      : [];
  } catch {
    return [];
  }
}

function rowsOf(result: any): any[] {
  if (Array.isArray(result) && Array.isArray(result[0])) return result[0];
  if (Array.isArray(result)) return result;
  return result?.rows ?? [];
}

const EMPTY: ProductPageRow = { salesBlocks: null, memberBlocks: null, seoTitle: null, seoDescription: null, seoImage: null };

export function createProductPagesStore(table: string, idColumn: string) {
  if (!/^[a-z0-9_]+$/.test(table) || !/^[a-zA-Z]+$/.test(idColumn)) throw new Error("Invalid page store name");
  let ensured: Promise<void> | null = null;
  const t = sql.raw(`\`${table}\``);
  const idCol = sql.raw(`\`${idColumn}\``);

  async function ensure(db: any) {
    if (!ensured) {
      ensured = db.execute(sql.raw(`CREATE TABLE IF NOT EXISTS \`${table}\` (
        \`${idColumn}\` int NOT NULL,
        \`orgId\` int NOT NULL,
        \`salesBlocks\` longtext,
        \`memberBlocks\` longtext,
        \`seoTitle\` varchar(255),
        \`seoDescription\` text,
        \`seoImage\` varchar(1024),
        \`updatedAt\` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT \`${table}_pk\` PRIMARY KEY(\`${idColumn}\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`)).then(() => undefined);
      ensured!.catch(() => { ensured = null; });
    }
    return ensured;
  }

  async function read(db: any, productId: number, orgId: number): Promise<ProductPageRow | null> {
    await ensure(db);
    const result = await db.execute(sql`SELECT \`salesBlocks\`, \`memberBlocks\`, \`seoTitle\`, \`seoDescription\`, \`seoImage\` FROM ${t} WHERE ${idCol} = ${productId} AND \`orgId\` = ${orgId} LIMIT 1`);
    return rowsOf(result)[0] ?? null;
  }

  async function write(db: any, productId: number, orgId: number, patch: Partial<ProductPageRow>) {
    const next = { ...((await read(db, productId, orgId)) ?? EMPTY), ...patch };
    await db.execute(sql`INSERT INTO ${t} (${idCol}, \`orgId\`, \`salesBlocks\`, \`memberBlocks\`, \`seoTitle\`, \`seoDescription\`, \`seoImage\`)
      VALUES (${productId}, ${orgId}, ${next.salesBlocks}, ${next.memberBlocks}, ${next.seoTitle}, ${next.seoDescription}, ${next.seoImage})
      ON DUPLICATE KEY UPDATE \`salesBlocks\` = VALUES(\`salesBlocks\`), \`memberBlocks\` = VALUES(\`memberBlocks\`), \`seoTitle\` = VALUES(\`seoTitle\`), \`seoDescription\` = VALUES(\`seoDescription\`), \`seoImage\` = VALUES(\`seoImage\`)`);
  }

  return { ensure, read, write };
}
